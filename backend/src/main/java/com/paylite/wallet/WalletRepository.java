package com.paylite.wallet;

import com.paylite.user.Role;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WalletRepository extends JpaRepository<Wallet, Long> {
    Optional<Wallet> findByUserId(Long userId);

    /** Only the id, so nothing is cached before the row is locked. */
    @Query("select w.id from Wallet w where w.user.id = :userId")
    Optional<Long> findIdByUserId(@Param("userId") Long userId);

    /** SELECT ... FOR UPDATE: other transactions wait until ours commits, so two payments can't both spend the same rupee. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Wallet w where w.id = :id")
    Optional<Wallet> lockById(@Param("id") Long id);

    long countByStatusAndUserRole(WalletStatus status, Role role);

    @Query("select coalesce(sum(w.balance), 0) from Wallet w where w.user.role = com.paylite.user.Role.USER")
    BigDecimal totalUserBalance();
}
