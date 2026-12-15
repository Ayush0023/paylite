package com.paylite.transaction;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<Transaction, Long>, JpaSpecificationExecutor<Transaction> {

    boolean existsByReference(String reference);

    @EntityGraph(attributePaths = {"fromWallet.user", "toWallet.user"})
    Optional<Transaction> findByReference(String reference);

    /** Locks the row so two admins can't reverse the same transfer at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Transaction t where t.reference = :reference")
    Optional<Transaction> lockByReference(@Param("reference") String reference);

    @EntityGraph(attributePaths = {"fromWallet.user", "toWallet.user"})
    Optional<Transaction> findByInitiatedByIdAndIdempotencyKey(Long userId, String key);

    /** Money that left this wallet today through transfers and withdrawals (counts toward the daily limit). */
    @Query("""
            select coalesce(sum(t.amount), 0) from Transaction t
            where t.fromWallet.id = :walletId and t.createdAt >= :since
              and t.type in (com.paylite.transaction.TxType.TRANSFER, com.paylite.transaction.TxType.WITHDRAWAL)""")
    BigDecimal outgoingSince(@Param("walletId") Long walletId, @Param("since") Instant since);

    /** Every movement touching a wallet in [from, to), oldest first, people loaded in the same query. */
    @EntityGraph(attributePaths = {"fromWallet.user", "toWallet.user"})
    @Query("""
            select t from Transaction t
            where (t.fromWallet.id = :walletId or t.toWallet.id = :walletId)
              and t.createdAt >= :from and t.createdAt < :to
            order by t.createdAt asc, t.id asc""")
    List<Transaction> forWalletBetween(@Param("walletId") Long walletId, @Param("from") Instant from, @Param("to") Instant to);

    /** The newest movement before a moment, used for a statement's opening balance. */
    @EntityGraph(attributePaths = {"fromWallet", "toWallet"})
    @Query("""
            select t from Transaction t
            where (t.fromWallet.id = :walletId or t.toWallet.id = :walletId) and t.createdAt < :before
            order by t.createdAt desc, t.id desc""")
    List<Transaction> latestBefore(@Param("walletId") Long walletId, @Param("before") Instant before, Pageable limit);

    @EntityGraph(attributePaths = {"fromWallet.user", "toWallet.user"})
    @Query("""
            select t from Transaction t
            where t.fromWallet.id = :walletId or t.toWallet.id = :walletId
            order by t.createdAt desc, t.id desc""")
    List<Transaction> recentForWallet(@Param("walletId") Long walletId, Pageable limit);

    @Query("""
            select t from Transaction t
            where t.createdAt >= :from and t.type <> com.paylite.transaction.TxType.REVERSAL""")
    List<Transaction> volumeSince(@Param("from") Instant from);
}
