package com.paylite.user;

import com.paylite.common.ApiException;
import java.util.Optional;
import org.springframework.stereotype.Component;

/** Finds a person by whatever they typed: email, phone number or PayLite handle (with or without "@paylite"). */
@Component
public class UserResolver {
    private final UserRepository users;

    public UserResolver(UserRepository users) { this.users = users; }

    public Optional<User> find(String identifier) {
        if (identifier == null || identifier.isBlank()) return Optional.empty();
        String raw = identifier.trim().toLowerCase();
        String digits = raw.replaceAll("\\D", "");
        if (raw.matches("^[+\\d\\s-]+$") && digits.length() >= 10) {
            return users.findByPhone(digits.substring(digits.length() - 10));
        }
        if (raw.contains("@")) {
            return users.findByEmailIgnoreCase(raw).or(() -> users.findByHandleIgnoreCase(raw));
        }
        return users.findByHandleIgnoreCase(raw + "@paylite");
    }

    /** Same as find, but only ordinary users (admins can't receive money) and a 404 when nobody matches. */
    public User require(String identifier) {
        return find(identifier).filter(u -> !u.isAdmin())
                .orElseThrow(() -> ApiException.notFound("No PayLite user with that email, phone or handle"));
    }
}
