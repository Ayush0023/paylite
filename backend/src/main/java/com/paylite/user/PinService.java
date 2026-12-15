package com.paylite.user;

import com.paylite.common.ApiException;
import com.paylite.config.PayLiteProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Checks the 4-digit transaction PIN. Runs in its own short transaction (callers check the PIN
 * before they start moving money), so a wrong attempt is saved even though the payment fails.
 */
@Service
public class PinService {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final Clock clock;
    private final int maxAttempts;
    private final Duration lockFor;

    public PinService(UserRepository users, PasswordEncoder encoder, Clock clock, PayLiteProperties props) {
        this.users = users;
        this.encoder = encoder;
        this.clock = clock;
        this.maxAttempts = props.limits().pinMaxAttempts();
        this.lockFor = Duration.ofMinutes(props.limits().pinLockMinutes());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void verify(Long userId, String pin) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
        Instant now = clock.instant();
        if (u.getPinLockedUntil() != null) {
            if (u.getPinLockedUntil().isAfter(now)) throw locked();
            u.setPinLockedUntil(null);
            u.setPinFailedAttempts(0);
        }
        if (pin != null && pin.matches("^\\d{4}$") && encoder.matches(pin, u.getPinHash())) {
            u.setPinFailedAttempts(0);
            return;
        }
        int fails = u.getPinFailedAttempts() + 1;
        if (fails >= maxAttempts) {
            u.setPinFailedAttempts(0);
            u.setPinLockedUntil(now.plus(lockFor));
            throw locked();
        }
        u.setPinFailedAttempts(fails);
        int left = maxAttempts - fails;
        throw ApiException.badRequest("INVALID_PIN", "Wrong PIN. " + left + (left == 1 ? " try" : " tries") + " left");
    }

    private ApiException locked() {
        return new ApiException(HttpStatus.LOCKED, "PIN_LOCKED",
                "Too many wrong PINs. Try again in " + lockFor.toMinutes() + " minutes");
    }
}
