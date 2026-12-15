package com.paylite.contact;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ContactRepository extends JpaRepository<Contact, Long> {
    @EntityGraph(attributePaths = "contact")
    List<Contact> findByOwnerIdOrderByCreatedAtAscIdAsc(Long ownerId);

    boolean existsByOwnerIdAndContactId(Long ownerId, Long contactId);
}
