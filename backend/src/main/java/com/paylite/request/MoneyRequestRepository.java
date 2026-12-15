package com.paylite.request;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MoneyRequestRepository extends JpaRepository<MoneyRequest, Long> {
    @EntityGraph(attributePaths = {"requester", "payer", "transaction"})
    List<MoneyRequest> findByPayerIdOrderByCreatedAtDescIdDesc(Long payerId);

    @EntityGraph(attributePaths = {"requester", "payer", "transaction"})
    List<MoneyRequest> findByRequesterIdOrderByCreatedAtDescIdDesc(Long requesterId);

    /** Locks the request row so it can't be paid twice at the same moment. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from MoneyRequest r where r.id = :id")
    Optional<MoneyRequest> lockById(@Param("id") Long id);
}
