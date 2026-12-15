package com.paylite.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.paylite.config.PayLiteProperties;
import com.paylite.security.AuthUser;
import com.paylite.security.JwtService;
import java.time.*;
import org.junit.jupiter.api.Test;

class JwtServiceTest {
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private static PayLiteProperties props(String secret) {
        return new PayLiteProperties("Asia/Kolkata", new PayLiteProperties.Jwt(secret, 60), null, null, null);
    }

    @Test
    void issuedTokenReadsBack() {
        JwtService jwt = new JwtService(props("a-long-enough-secret-for-hs256-signing!!"), Clock.system(IST));
        JwtService.Token t = jwt.issue(42L, "ADMIN");
        assertThat(jwt.parse(t.value())).contains(new AuthUser(42L, "ADMIN"));
    }

    @Test
    void expiredTokenIsRejected() {
        Instant start = Instant.parse("2026-12-01T10:00:00Z");
        JwtService issuer = new JwtService(props("a-long-enough-secret-for-hs256-signing!!"), Clock.fixed(start, IST));
        String token = issuer.issue(1L, "USER").value();
        JwtService later = new JwtService(props("a-long-enough-secret-for-hs256-signing!!"),
                Clock.fixed(start.plus(Duration.ofMinutes(61)), IST));
        assertThat(later.parse(token)).isEmpty();
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        String token = new JwtService(props("secret-number-one-is-at-least-32-chars"), Clock.system(IST)).issue(1L, "USER").value();
        JwtService other = new JwtService(props("secret-number-two-is-at-least-32-chars"), Clock.system(IST));
        assertThat(other.parse(token)).isEmpty();
        assertThat(other.parse("not-a-token")).isEmpty();
    }

    @Test
    void shortSecretIsRefusedAtStartup() {
        assertThatThrownBy(() -> new JwtService(props("too-short"), Clock.system(IST)))
                .isInstanceOf(IllegalStateException.class);
    }
}
