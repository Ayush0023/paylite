package com.paylite.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.security.LoginRateLimiter;
import java.time.*;
import org.junit.jupiter.api.Test;

class LoginRateLimiterTest {

    /** A clock the test can move forward. */
    static class MovableClock extends Clock {
        Instant now = Instant.parse("2026-12-15T10:00:00Z");
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    @Test
    void blocksAfterTheLimitAndRecoversAfterAMinute() {
        MovableClock clock = new MovableClock();
        LoginRateLimiter limiter = new LoginRateLimiter(3, clock);
        assertThat(limiter.tryAcquire("1.1.1.1")).isTrue();
        assertThat(limiter.tryAcquire("1.1.1.1")).isTrue();
        assertThat(limiter.tryAcquire("1.1.1.1")).isTrue();
        assertThat(limiter.tryAcquire("1.1.1.1")).isFalse();
        assertThat(limiter.tryAcquire("2.2.2.2")).isTrue();   // other clients aren't affected
        clock.now = clock.now.plusSeconds(61);
        assertThat(limiter.tryAcquire("1.1.1.1")).isTrue();
    }
}
