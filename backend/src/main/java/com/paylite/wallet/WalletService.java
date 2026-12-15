package com.paylite.wallet;

import com.paylite.common.ApiException;
import com.paylite.config.PayLiteProperties;
import com.paylite.transaction.*;
import com.paylite.transaction.TransactionDtos.TransactionView;
import com.paylite.user.PinService;
import com.paylite.user.User;
import com.paylite.user.UserRepository;
import com.paylite.user.UserResolver;
import com.paylite.wallet.WalletDtos.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.function.Supplier;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Every rupee that moves goes through here.
 *
 * Order of work for a payment:
 * 1. Same Idempotency-Key seen before? Return that result, move nothing.
 * 2. Check the PIN (its own small transaction, so wrong tries are remembered).
 * 3. In one database transaction: lock the wallets (always lowest id first, so two opposite
 *    payments can't deadlock), check status, balance and limits, update balances, write the record.
 */
@Service
public class WalletService {
    private final WalletRepository wallets;
    private final UserRepository users;
    private final TransactionRepository transactions;
    private final UserResolver resolver;
    private final PinService pins;
    private final ReferenceGenerator refs;
    private final Clock clock;
    private final PayLiteProperties.Limits limits;
    private final TransactionTemplate tx;

    public WalletService(WalletRepository wallets, UserRepository users, TransactionRepository transactions,
                         UserResolver resolver, PinService pins, ReferenceGenerator refs, Clock clock,
                         PayLiteProperties props, PlatformTransactionManager txManager) {
        this.wallets = wallets;
        this.users = users;
        this.transactions = transactions;
        this.resolver = resolver;
        this.pins = pins;
        this.refs = refs;
        this.clock = clock;
        this.limits = props.limits();
        this.tx = new TransactionTemplate(txManager);
    }

    // ---------- reading ----------

    @Transactional(readOnly = true)
    public WalletView view(Long userId) {
        Wallet w = walletOf(userId);
        return new WalletView(w.getId(), w.getBalance(), "INR", w.getStatus(), limits.dailyOutgoing(),
                spentToday(w.getId()), limits.balanceCap());
    }

    public Wallet walletOf(Long userId) {
        return wallets.findByUserId(userId).orElseThrow(() -> ApiException.notFound("Wallet not found"));
    }

    /** The wallet id for a person. Use this before locking: it doesn't load the wallet itself. */
    public Long walletIdOf(Long userId) {
        return wallets.findIdByUserId(userId).orElseThrow(() -> ApiException.notFound("Wallet not found"));
    }

    public BigDecimal spentToday(Long walletId) {
        return transactions.outgoingSince(walletId, startOfToday()).setScale(2, RoundingMode.HALF_UP);
    }

    public Instant startOfToday() {
        return LocalDate.now(clock).atStartOfDay(clock.getZone()).toInstant();
    }

    // ---------- top-up (simulated) ----------

    public TransactionView topup(Long userId, TopupRequest req, String idempotencyKey) {
        PaymentMethod method = req.method();
        if (method == PaymentMethod.BANK || method == PaymentMethod.WALLET) {
            throw ApiException.badRequest("VALIDATION_FAILED", "Choose UPI, card or net banking");
        }
        BigDecimal amount = money(req.amount());
        return idempotent(userId, idempotencyKey, TxType.TOPUP, amount, () -> tx.execute(s -> {
            Wallet w = lock(walletIdOf(userId));
            requireActive(w, "Your wallet is frozen. Please contact support.");
            if (w.getBalance().add(amount).compareTo(limits.balanceCap()) > 0) {
                throw limit("Your wallet can hold at most ₹" + plain(limits.balanceCap()));
            }
            w.setBalance(w.getBalance().add(amount));
            Transaction t = base(TxType.TOPUP, amount, method, userId, idempotencyKey);
            t.setToWallet(w);
            t.setToBalanceAfter(w.getBalance());
            t.setNote("Added via " + label(method) + " (simulated)");
            return TransactionView.of(transactions.save(t), w.getId());
        }));
    }

    // ---------- withdraw to bank (simulated) ----------

    public TransactionView withdraw(Long userId, WithdrawRequest req) {
        BigDecimal amount = money(req.amount());
        pins.verify(userId, req.pin());
        return tx.execute(s -> {
            Wallet w = lock(walletIdOf(userId));
            requireActive(w, "Your wallet is frozen. Please contact support.");
            checkSpend(w, amount);
            w.setBalance(w.getBalance().subtract(amount));
            Transaction t = base(TxType.WITHDRAWAL, amount, PaymentMethod.BANK, userId, null);
            t.setFromWallet(w);
            t.setFromBalanceAfter(w.getBalance());
            t.setNote("Withdrawn to linked bank account (simulated)");
            return TransactionView.of(transactions.save(t), w.getId());
        });
    }

    // ---------- send money ----------

    public TransactionView transfer(Long userId, TransferRequest req, String idempotencyKey) {
        BigDecimal amount = money(req.amount());
        return idempotent(userId, idempotencyKey, TxType.TRANSFER, amount, () -> {
            User recipient = resolver.require(req.recipient());
            if (recipient.getId().equals(userId)) {
                throw ApiException.badRequest("SELF_TRANSFER", "You can't send money to yourself");
            }
            pins.verify(userId, req.pin());
            Category category = req.category() == null ? Category.OTHER : req.category();
            // Build the response inside the transaction too, while the people on both sides can still be loaded.
            return tx.execute(s -> {
                Transaction t = move(userId, recipient.getId(), amount, blankToNull(req.note()), category, idempotencyKey);
                return TransactionView.of(t, t.getFromWallet().getId());
            });
        });
    }

    /**
     * Moves money between two people's wallets. Must run inside a transaction; the PIN must already be checked.
     * Also used when someone pays a money request.
     */
    public Transaction move(Long fromUserId, Long toUserId, BigDecimal amount, String note, Category category, String idempotencyKey) {
        Long fromId = walletIdOf(fromUserId);
        Long toId = walletIdOf(toUserId);
        Wallet[] locked = lockPair(fromId, toId);
        Wallet from = locked[0].getId().equals(fromId) ? locked[0] : locked[1];
        Wallet to = from == locked[0] ? locked[1] : locked[0];

        requireActive(from, "Your wallet is frozen. Please contact support.");
        requireActive(to, "This person's wallet can't receive money right now");
        checkSpend(from, amount);
        if (to.getBalance().add(amount).compareTo(limits.balanceCap()) > 0) {
            throw limit("This person's wallet can't hold more money right now");
        }
        from.setBalance(from.getBalance().subtract(amount));
        to.setBalance(to.getBalance().add(amount));

        Transaction t = base(TxType.TRANSFER, amount, PaymentMethod.WALLET, fromUserId, idempotencyKey);
        t.setFromWallet(from);
        t.setToWallet(to);
        t.setFromBalanceAfter(from.getBalance());
        t.setToBalanceAfter(to.getBalance());
        t.setNote(note);
        t.setCategory(category);
        return transactions.save(t);
    }

    // ---------- admin reversal ----------

    /** Sends a transfer's money back from the receiver to the sender. Works even if a wallet is frozen. */
    public Transaction reverse(Long adminId, String reference, String reason) {
        return tx.execute(s -> {
            Transaction original = transactions.lockByReference(reference)
                    .orElseThrow(() -> ApiException.notFound("No transaction with that reference"));
            if (original.getType() != TxType.TRANSFER) throw ApiException.invalidState("Only transfers can be reversed");
            if (original.getStatus() != TxStatus.SUCCESS) throw ApiException.invalidState("This transfer is already reversed");
            Wallet[] locked = lockPair(original.getFromWallet().getId(), original.getToWallet().getId());
            Wallet sender = locked[0].getId().equals(original.getFromWallet().getId()) ? locked[0] : locked[1];
            Wallet receiver = sender == locked[0] ? locked[1] : locked[0];
            BigDecimal amount = original.getAmount();
            if (receiver.getBalance().compareTo(amount) < 0) {
                throw ApiException.badRequest("INSUFFICIENT_FUNDS", "The receiver no longer has enough balance to reverse this");
            }
            receiver.setBalance(receiver.getBalance().subtract(amount));
            sender.setBalance(sender.getBalance().add(amount));
            original.setStatus(TxStatus.REVERSED);

            Transaction r = base(TxType.REVERSAL, amount, PaymentMethod.WALLET, adminId, null);
            r.setFromWallet(receiver);
            r.setToWallet(sender);
            r.setFromBalanceAfter(receiver.getBalance());
            r.setToBalanceAfter(sender.getBalance());
            r.setReversalOf(original);
            r.setReversalReason(reason);
            r.setNote("Reversal of " + original.getReference() + (reason == null || reason.isBlank() ? "" : ": " + reason.trim()));
            transactions.save(r);
            return original;
        });
    }

    // ---------- helpers ----------

    private TransactionView idempotent(Long userId, String key, TxType type, BigDecimal amount, Supplier<TransactionView> work) {
        if (key == null || key.isBlank()) return work.get();
        if (key.length() > 64) throw ApiException.badRequest("VALIDATION_FAILED", "Idempotency-Key must be at most 64 characters");
        Optional<TransactionView> earlier = previous(userId, key, type, amount);
        if (earlier.isPresent()) return earlier.get();
        try {
            return work.get();
        } catch (DataIntegrityViolationException race) {
            // Two identical requests arrived together; the other one won. Return its result.
            return previous(userId, key, type, amount).orElseThrow(() -> race);
        }
    }

    private Optional<TransactionView> previous(Long userId, String key, TxType type, BigDecimal amount) {
        return transactions.findByInitiatedByIdAndIdempotencyKey(userId, key).map(t -> {
            if (t.getType() != type || t.getAmount().compareTo(amount) != 0) {
                throw ApiException.invalidState("This Idempotency-Key was already used for a different payment");
            }
            Long viewer = walletOf(userId).getId();
            return TransactionView.of(t, viewer);
        });
    }

    private void checkSpend(Wallet from, BigDecimal amount) {
        if (from.getBalance().compareTo(amount) < 0) {
            throw ApiException.badRequest("INSUFFICIENT_FUNDS", "Not enough balance");
        }
        BigDecimal after = spentToday(from.getId()).add(amount);
        if (after.compareTo(limits.dailyOutgoing()) > 0) {
            throw limit("This would cross your daily limit of ₹" + plain(limits.dailyOutgoing()));
        }
    }

    private Wallet lock(Long walletId) {
        return wallets.lockById(walletId).orElseThrow(() -> ApiException.notFound("Wallet not found"));
    }

    private Wallet[] lockPair(Long a, Long b) {
        Wallet first = lock(Math.min(a, b));
        Wallet second = lock(Math.max(a, b));
        return new Wallet[] {first, second};
    }

    private Transaction base(TxType type, BigDecimal amount, PaymentMethod method, Long initiatorId, String key) {
        Transaction t = new Transaction();
        t.setReference(refs.next());
        t.setType(type);
        t.setAmount(amount);
        t.setMethod(method);
        t.setInitiatedBy(users.getReferenceById(initiatorId));
        t.setIdempotencyKey(key == null || key.isBlank() ? null : key);
        t.setCreatedAt(clock.instant());
        return t;
    }

    private static void requireActive(Wallet w, String message) {
        if (w.isFrozen()) throw new ApiException(HttpStatus.FORBIDDEN, "WALLET_FROZEN", message);
    }

    private static ApiException limit(String message) {
        return ApiException.badRequest("LIMIT_EXCEEDED", message);
    }

    public static BigDecimal money(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private static String plain(BigDecimal v) {
        return String.format("%,.0f", v);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String label(PaymentMethod m) {
        return switch (m) {
            case UPI -> "UPI";
            case CARD -> "card";
            case NETBANKING -> "net banking";
            default -> m.name();
        };
    }
}
