package com.paylite.config;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "paylite")
public record PayLiteProperties(String zone, Jwt jwt, Cors cors, Auth auth, Limits limits) {
    public record Jwt(String secret, long ttlMinutes) {}
    public record Cors(List<String> allowedOrigins) {}
    public record Auth(int rateLimitPerMinute) {}
    public record Limits(BigDecimal minAmount, BigDecimal maxAmount, BigDecimal dailyOutgoing, BigDecimal balanceCap,
                         int pinMaxAttempts, int pinLockMinutes) {}
}
