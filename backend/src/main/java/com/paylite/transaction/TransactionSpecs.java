package com.paylite.transaction;

import com.paylite.transaction.TransactionDtos.Direction;
import com.paylite.user.User;
import com.paylite.wallet.Wallet;
import jakarta.persistence.criteria.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

/** Builds the WHERE clause for the history screen from whichever filters were filled in. */
public final class TransactionSpecs {
    private TransactionSpecs() {}

    public record Filter(String q, TxType type, TxStatus status, Direction direction, Instant from, Instant to,
                         BigDecimal minAmount, BigDecimal maxAmount) {}

    /** History of one wallet, as that wallet's owner sees it. */
    public static Specification<Transaction> forWallet(Long walletId, Filter f) {
        return (root, query, cb) -> {
            Join<Transaction, Wallet> fw = root.join("fromWallet", JoinType.LEFT);
            Join<Transaction, Wallet> tw = root.join("toWallet", JoinType.LEFT);
            Join<Wallet, User> fu = fw.join("user", JoinType.LEFT);
            Join<Wallet, User> tu = tw.join("user", JoinType.LEFT);
            Predicate mineOut = cb.equal(fw.get("id"), walletId);
            Predicate mineIn = cb.equal(tw.get("id"), walletId);

            List<Predicate> p = new ArrayList<>();
            if (f.direction() == Direction.IN) p.add(mineIn);
            else if (f.direction() == Direction.OUT) p.add(mineOut);
            else p.add(cb.or(mineIn, mineOut));
            common(root, cb, f, p);
            if (hasText(f.q())) {
                String like = like(f.q());
                // Match the other person only, so searching your own name doesn't return everything.
                Predicate otherIsReceiver = cb.and(mineOut, cb.or(cb.like(cb.lower(tu.get("fullName")), like), cb.like(cb.lower(tu.get("handle")), like)));
                Predicate otherIsSender = cb.and(mineIn, cb.or(cb.like(cb.lower(fu.get("fullName")), like), cb.like(cb.lower(fu.get("handle")), like)));
                p.add(cb.or(cb.like(cb.lower(root.get("reference")), like), cb.like(cb.lower(root.get("note")), like),
                        otherIsReceiver, otherIsSender));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
    }

    /** Every transaction, for the admin. */
    public static Specification<Transaction> all(Filter f) {
        return (root, query, cb) -> {
            Join<Wallet, User> fu = root.join("fromWallet", JoinType.LEFT).join("user", JoinType.LEFT);
            Join<Wallet, User> tu = root.join("toWallet", JoinType.LEFT).join("user", JoinType.LEFT);
            List<Predicate> p = new ArrayList<>();
            common(root, cb, f, p);
            if (hasText(f.q())) {
                String like = like(f.q());
                p.add(cb.or(cb.like(cb.lower(root.get("reference")), like), cb.like(cb.lower(root.get("note")), like),
                        cb.like(cb.lower(fu.get("fullName")), like), cb.like(cb.lower(fu.get("handle")), like),
                        cb.like(cb.lower(tu.get("fullName")), like), cb.like(cb.lower(tu.get("handle")), like)));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
    }

    private static void common(Root<Transaction> root, CriteriaBuilder cb, Filter f, List<Predicate> p) {
        if (f.type() != null) p.add(cb.equal(root.get("type"), f.type()));
        if (f.status() != null) p.add(cb.equal(root.get("status"), f.status()));
        if (f.from() != null) p.add(cb.greaterThanOrEqualTo(root.get("createdAt"), f.from()));
        if (f.to() != null) p.add(cb.lessThan(root.get("createdAt"), f.to()));
        if (f.minAmount() != null) p.add(cb.greaterThanOrEqualTo(root.get("amount"), f.minAmount()));
        if (f.maxAmount() != null) p.add(cb.lessThanOrEqualTo(root.get("amount"), f.maxAmount()));
    }

    private static boolean hasText(String s) { return s != null && !s.isBlank(); }

    private static String like(String q) {
        return "%" + q.trim().toLowerCase().replace("%", "").replace("_", "") + "%";
    }
}
