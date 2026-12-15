package com.paylite.wallet;

import com.paylite.user.User;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "wallets")
public class Wallet {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;
    @Column(nullable = false, precision = 14, scale = 2) private BigDecimal balance = BigDecimal.ZERO.setScale(2);
    @Enumerated(EnumType.STRING) @Column(nullable = false) private WalletStatus status = WalletStatus.ACTIVE;
    /** Optimistic-lock version: a second safety net on top of the row lock taken for every money movement. */
    @Version private long version;
    @Column(nullable = false) private Instant createdAt;

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public BigDecimal getBalance() { return balance; }
    public void setBalance(BigDecimal balance) { this.balance = balance; }
    public WalletStatus getStatus() { return status; }
    public void setStatus(WalletStatus status) { this.status = status; }
    public long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public boolean isFrozen() { return status == WalletStatus.FROZEN; }
}
