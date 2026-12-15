package com.paylite.admin;

import com.paylite.common.ApiException;
import com.paylite.common.PageResponse;
import com.paylite.transaction.*;
import com.paylite.transaction.TransactionDtos.AdminTransactionView;
import com.paylite.transaction.TransactionSpecs.Filter;
import com.paylite.user.Role;
import com.paylite.user.User;
import com.paylite.user.UserRepository;
import com.paylite.wallet.Wallet;
import com.paylite.wallet.WalletRepository;
import com.paylite.wallet.WalletService;
import com.paylite.wallet.WalletStatus;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminService {
    private final UserRepository users;
    private final WalletRepository wallets;
    private final TransactionRepository transactions;
    private final WalletService walletService;
    private final Clock clock;

    public AdminService(UserRepository users, WalletRepository wallets, TransactionRepository transactions,
                        WalletService walletService, Clock clock) {
        this.users = users;
        this.wallets = wallets;
        this.transactions = transactions;
        this.walletService = walletService;
        this.clock = clock;
    }

    public record DayVolume(LocalDate date, BigDecimal volume, long count) {}
    public record Stats(long users, long activeWallets, long frozenWallets, BigDecimal totalBalance,
                        BigDecimal todayVolume, long todayCount, List<DayVolume> days) {}
    public record AdminUserView(Long id, String fullName, String email, String phone, String handle, Role role,
                                Instant createdAt, BigDecimal balance, WalletStatus walletStatus) {}

    @Transactional(readOnly = true)
    public Stats stats() {
        ZoneId zone = clock.getZone();
        LocalDate today = LocalDate.now(clock);
        LocalDate first = today.minusDays(6);
        Map<LocalDate, BigDecimal> volume = new LinkedHashMap<>();
        Map<LocalDate, Long> count = new HashMap<>();
        for (int i = 0; i < 7; i++) volume.put(first.plusDays(i), BigDecimal.ZERO);
        for (Transaction t : transactions.volumeSince(first.atStartOfDay(zone).toInstant())) {
            LocalDate d = t.getCreatedAt().atZone(zone).toLocalDate();
            if (!volume.containsKey(d)) continue;
            volume.merge(d, t.getAmount(), BigDecimal::add);
            count.merge(d, 1L, Long::sum);
        }
        List<DayVolume> days = volume.entrySet().stream()
                .map(e -> new DayVolume(e.getKey(), e.getValue().setScale(2), count.getOrDefault(e.getKey(), 0L))).toList();
        DayVolume last = days.get(days.size() - 1);
        return new Stats(users.countByRole(Role.USER),
                wallets.countByStatusAndUserRole(WalletStatus.ACTIVE, Role.USER),
                wallets.countByStatusAndUserRole(WalletStatus.FROZEN, Role.USER),
                wallets.totalUserBalance().setScale(2), last.volume(), last.count(), days);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminUserView> users(String q, int page, int size) {
        var result = users.search(q == null ? "" : q.trim().toLowerCase(),
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), Sort.by("createdAt", "id")));
        return PageResponse.of(result, this::view);
    }

    @Transactional
    public AdminUserView setFrozen(Long userId, boolean frozen) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
        if (u.isAdmin()) throw ApiException.invalidState("An admin's wallet can't be frozen");
        Wallet w = wallets.lockById(walletService.walletIdOf(userId)).orElseThrow();
        WalletStatus target = frozen ? WalletStatus.FROZEN : WalletStatus.ACTIVE;
        if (w.getStatus() == target) throw ApiException.invalidState("Wallet is already " + target.name().toLowerCase());
        w.setStatus(target);
        return view(u);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminTransactionView> transactions(String q, TxType type, TxStatus status, int page, int size) {
        Filter f = new Filter(q, type, status, null, null, null, null, null);
        var result = transactions.findAll(TransactionSpecs.all(f),
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), TransactionService.NEWEST_FIRST));
        return PageResponse.of(result, AdminTransactionView::of);
    }

    @Transactional
    public AdminTransactionView reverse(Long adminId, String reference, String reason) {
        walletService.reverse(adminId, reference, reason);
        return AdminTransactionView.of(transactions.findByReference(reference).orElseThrow());
    }

    private AdminUserView view(User u) {
        Wallet w = walletService.walletOf(u.getId());
        return new AdminUserView(u.getId(), u.getFullName(), u.getEmail(), u.getPhone(), u.getHandle(), u.getRole(),
                u.getCreatedAt(), w.getBalance(), w.getStatus());
    }
}
