package com.paylite.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paylite.common.ApiError;
import com.paylite.config.PayLiteProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Slows down password guessing: limits POSTs to /api/auth/* per client address. */
@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private final LoginRateLimiter limiter;
    private final ObjectMapper mapper;

    public RateLimitFilter(PayLiteProperties props, Clock clock, ObjectMapper mapper) {
        this.limiter = new LoginRateLimiter(props.auth().rateLimitPerMinute(), clock);
        this.mapper = mapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest req) {
        return !("POST".equals(req.getMethod()) && req.getRequestURI().startsWith("/api/auth/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (!limiter.tryAcquire(req.getRemoteAddr())) {
            res.setStatus(429);
            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
            mapper.writeValue(res.getOutputStream(), new ApiError(429, "Too Many Requests", "TOO_MANY_REQUESTS",
                    "Too many attempts. Please wait a minute and try again.", null));
            return;
        }
        chain.doFilter(req, res);
    }
}
