package com.paylite.user;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);
    Optional<User> findByPhone(String phone);
    Optional<User> findByHandleIgnoreCase(String handle);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByPhone(String phone);
    boolean existsByHandleIgnoreCase(String handle);
    long countByRole(Role role);

    @Query("""
            select u from User u
            where u.role = com.paylite.user.Role.USER and u.id <> :me
              and (lower(u.fullName) like :q or lower(u.email) like :q or lower(u.handle) like :q or u.phone like :q)
            order by u.fullName""")
    List<User> lookup(@Param("me") Long me, @Param("q") String likePattern, Pageable page);

    @Query("""
            select u from User u
            where :q = '' or lower(u.fullName) like concat('%', :q, '%') or lower(u.email) like concat('%', :q, '%')
               or lower(u.handle) like concat('%', :q, '%') or u.phone like concat('%', :q, '%')""")
    Page<User> search(@Param("q") String q, Pageable page);
}
