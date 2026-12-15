package com.paylite.transaction;

import com.paylite.user.User;
import com.paylite.user.UserDtos.UserLite;
import com.paylite.wallet.Wallet;
import java.math.BigDecimal;
import java.time.Instant;

public final class TransactionDtos {
    private TransactionDtos() {}

    public enum Direction { IN, OUT }

    /** A movement as one person sees it: whether money came in or went out, who was on the other side, their balance after. */
    public record TransactionView(Long id, String reference, TxType type, Direction direction, BigDecimal amount,
                                  TxStatus status, String note, Category category, PaymentMethod method,
                                  UserLite counterparty, BigDecimal balanceAfter, Instant createdAt) {

        public static TransactionView of(Transaction t, Long viewerWalletId) {
            boolean incoming = t.getToWallet() != null && t.getToWallet().getId().equals(viewerWalletId);
            Wallet other = incoming ? t.getFromWallet() : t.getToWallet();
            User otherUser = other == null ? null : other.getUser();
            return new TransactionView(t.getId(), t.getReference(), t.getType(), incoming ? Direction.IN : Direction.OUT,
                    t.getAmount(), t.getStatus(), t.getNote(), t.getCategory(), t.getMethod(), UserLite.of(otherUser),
                    incoming ? t.getToBalanceAfter() : t.getFromBalanceAfter(), t.getCreatedAt());
        }

        /** Signed amount: positive for money in, negative for money out. */
        public BigDecimal signedAmount() {
            return direction == Direction.IN ? amount : amount.negate();
        }
    }

    /** The admin's neutral view: both sides, no "in" or "out". */
    public record AdminTransactionView(Long id, String reference, TxType type, BigDecimal amount, TxStatus status,
                                       UserLite from, UserLite to, String note, PaymentMethod method, Instant createdAt) {
        public static AdminTransactionView of(Transaction t) {
            return new AdminTransactionView(t.getId(), t.getReference(), t.getType(), t.getAmount(), t.getStatus(),
                    t.getFromWallet() == null ? null : UserLite.of(t.getFromWallet().getUser()),
                    t.getToWallet() == null ? null : UserLite.of(t.getToWallet().getUser()),
                    t.getNote(), t.getMethod(), t.getCreatedAt());
        }
    }
}
