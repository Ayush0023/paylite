package com.paylite.contact;

import com.paylite.common.ApiException;
import com.paylite.security.AuthUser;
import com.paylite.user.User;
import com.paylite.user.UserDtos.UserLite;
import com.paylite.user.UserRepository;
import com.paylite.user.UserResolver;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/contacts")
public class ContactController {
    private final ContactRepository contacts;
    private final UserRepository users;
    private final UserResolver resolver;
    private final Clock clock;

    public ContactController(ContactRepository contacts, UserRepository users, UserResolver resolver, Clock clock) {
        this.contacts = contacts;
        this.users = users;
        this.resolver = resolver;
        this.clock = clock;
    }

    public record AddContact(@NotBlank(message = "is required") String identifier,
                             @Size(max = 40, message = "must be at most 40 characters") String nickname) {}

    public record ContactView(Long id, String nickname, UserLite user) {
        static ContactView of(Contact c) { return new ContactView(c.getId(), c.getNickname(), UserLite.of(c.getContact())); }
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ContactView> list(@AuthenticationPrincipal AuthUser me) {
        return contacts.findByOwnerIdOrderByCreatedAtAscIdAsc(me.id()).stream().map(ContactView::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ContactView add(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody AddContact req) {
        User u = resolver.require(req.identifier());
        if (u.getId().equals(me.id())) throw ApiException.badRequest("SELF_TRANSFER", "You can't add yourself as a contact");
        if (contacts.existsByOwnerIdAndContactId(me.id(), u.getId())) {
            throw ApiException.invalidState(u.getFullName() + " is already in your contacts");
        }
        Contact c = new Contact();
        c.setOwner(users.getReferenceById(me.id()));
        c.setContact(u);
        c.setNickname(req.nickname() == null || req.nickname().isBlank() ? null : req.nickname().trim());
        c.setCreatedAt(clock.instant());
        return ContactView.of(contacts.save(c));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void remove(@AuthenticationPrincipal AuthUser me, @PathVariable Long id) {
        Contact c = contacts.findById(id).filter(x -> x.getOwner().getId().equals(me.id()))
                .orElseThrow(() -> ApiException.notFound("Contact not found"));
        contacts.delete(c);
    }
}
