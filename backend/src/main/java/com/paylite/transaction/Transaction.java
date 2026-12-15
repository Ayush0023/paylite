package com.paylite.transaction;

import com.paylite.user.User;
import com.paylite.wallet.Wallet;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * One money movement. A top-up has only a "to" wallet, a withdrawal only a "from" wallet,
 * a transfer and a reversal have both. Each side's balance right after the movement is stored,
 * which makes statements and audits easy.
 */
@Entity
@Table(name = "transactions")
public class Transaction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, unique = true) private String reference;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private TxType type;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private TxStatus status = TxStatus.SUCCESS;
    @Column(nullable = false, precision = 14, scale = 2) private BigDecimal amount;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "from_wallet_id") private Wallet fromWallet;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "to_wallet_id") private Wallet toWallet;
    @Column(precision = 14, scale = 2) private BigDecimal fromBalanceAfter;
    @Column(precision = 14, scale = 2) private BigDecimal toBalanceAfter;
    private String note;
    @Enumerated(EnumType.STRING) private Category category;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private PaymentMethod method;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "initiated_by") private User initiatedBy;
    private String idempotencyKey;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "reversal_of_id") private Transaction reversalOf;
    private String reversalReason;
    @Column(nullable = false) private Instant createdAt;

    public Long getId() { return id; }
    public String getReference() { return reference; }
    public void setReference(String reference) { this.reference = reference; }
    public TxType getType() { return type; }
    public void setType(TxType type) { this.type = type; }
    public TxStatus getStatus() { return status; }
    public void setStatus(TxStatus status) { this.status = status; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public Wallet getFromWallet() { return fromWallet; }
    public void setFromWallet(Wallet fromWallet) { this.fromWallet = fromWallet; }
    public Wallet getToWallet() { return toWallet; }
    public void setToWallet(Wallet toWallet) { this.toWallet = toWallet; }
    public BigDecimal getFromBalanceAfter() { return fromBalanceAfter; }
    public void setFromBalanceAfter(BigDecimal v) { this.fromBalanceAfter = v; }
    public BigDecimal getToBalanceAfter() { return toBalanceAfter; }
    public void setToBalanceAfter(BigDecimal v) { this.toBalanceAfter = v; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Category getCategory() { return category; }
    public void setCategory(Category category) { this.category = category; }
    public PaymentMethod getMethod() { return method; }
    public void setMethod(PaymentMethod method) { this.method = method; }
    public User getInitiatedBy() { return initiatedBy; }
    public void setInitiatedBy(User initiatedBy) { this.initiatedBy = initiatedBy; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public Transaction getReversalOf() { return reversalOf; }
    public void setReversalOf(Transaction reversalOf) { this.reversalOf = reversalOf; }
    public String getReversalReason() { return reversalReason; }
    public void setReversalReason(String reversalReason) { this.reversalReason = reversalReason; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
