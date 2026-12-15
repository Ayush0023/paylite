package com.paylite.contact;

import com.paylite.user.User;
import jakarta.persistence.*;
import java.time.Instant;

/** Someone the owner pays often, saved with an optional nickname. */
@Entity
@Table(name = "contacts")
public class Contact {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "owner_id") private User owner;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "contact_id") private User contact;
    private String nickname;
    @Column(nullable = false) private Instant createdAt;

    public Long getId() { return id; }
    public User getOwner() { return owner; }
    public void setOwner(User owner) { this.owner = owner; }
    public User getContact() { return contact; }
    public void setContact(User contact) { this.contact = contact; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
