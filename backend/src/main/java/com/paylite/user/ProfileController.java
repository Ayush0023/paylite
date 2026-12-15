package com.paylite.user;

import com.paylite.security.AuthUser;
import com.paylite.user.UserDtos.*;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ProfileController {
    private final UserService users;
    private final UserRepository repo;

    public ProfileController(UserService users, UserRepository repo) {
        this.users = users;
        this.repo = repo;
    }

    @GetMapping("/me")
    public UserView me(@AuthenticationPrincipal AuthUser me) {
        return users.me(me.id());
    }

    @PutMapping("/me")
    public UserView update(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody UpdateProfileRequest req) {
        return users.updateProfile(me.id(), req);
    }

    @PostMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody ChangePasswordRequest req) {
        users.changePassword(me.id(), req);
    }

    @PostMapping("/me/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePin(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody ChangePinRequest req) {
        users.changePin(me.id(), req);
    }

    /** Recipient search while typing. Never returns yourself or admins. */
    @GetMapping("/users/lookup")
    public List<UserLite> lookup(@AuthenticationPrincipal AuthUser me, @RequestParam(defaultValue = "") String q) {
        String term = q.trim().toLowerCase();
        if (term.length() < 2) return List.of();
        String like = "%" + term.replace("\\", "").replace("%", "").replace("_", "") + "%";
        return repo.lookup(me.id(), like, PageRequest.of(0, 8)).stream().map(UserLite::of).toList();
    }
}
