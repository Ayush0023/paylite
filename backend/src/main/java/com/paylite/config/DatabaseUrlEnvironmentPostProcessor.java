package com.paylite.config;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * Lets DATABASE_URL be a plain PostgreSQL URL, the format Neon, Render and Heroku hand out:
 * {@code postgresql://user:pass@host/db?sslmode=require&channel_binding=require}.
 * JDBC can't use that directly, so it is turned into {@code jdbc:postgresql://host/db?sslmode=require}
 * plus a separate username and password.
 * <p>
 * Only runs when DATABASE_URL starts with {@code postgres://} or {@code postgresql://}. A {@code jdbc:} URL,
 * or no DATABASE_URL at all, leaves the normal settings in application.yml untouched.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {
    static final String SOURCE_NAME = "databaseUrlFromEnv";
    // Query parameters the PostgreSQL JDBC driver understands with the same name. Others (e.g. channel_binding) are dropped.
    private static final List<String> KEPT_PARAMS = List.of("sslmode", "sslrootcert", "options", "currentSchema");

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication application) {
        Map<String, Object> props = toDataSourceProperties(env.getProperty("DATABASE_URL"));
        if (!props.isEmpty()) {
            env.getPropertySources().addFirst(new MapPropertySource(SOURCE_NAME, props));
        }
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }

    /** Returns spring.datasource.* values for a postgres(ql):// URL, or an empty map for anything else. */
    static Map<String, Object> toDataSourceProperties(String databaseUrl) {
        if (databaseUrl == null) return Map.of();
        String raw = databaseUrl.trim();
        if (!raw.startsWith("postgres://") && !raw.startsWith("postgresql://")) return Map.of();

        URI uri = URI.create(raw);
        if (uri.getHost() == null) throw new IllegalArgumentException("DATABASE_URL has no host");

        StringBuilder jdbc = new StringBuilder("jdbc:postgresql://").append(uri.getHost());
        if (uri.getPort() != -1) jdbc.append(':').append(uri.getPort());
        jdbc.append(uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath());

        StringJoiner query = new StringJoiner("&");
        if (uri.getRawQuery() != null) {
            for (String pair : uri.getRawQuery().split("&")) {
                String name = pair.contains("=") ? pair.substring(0, pair.indexOf('=')) : pair;
                if (KEPT_PARAMS.contains(name)) query.add(pair);
            }
        }
        if (query.length() > 0) jdbc.append('?').append(query);

        Map<String, Object> props = new LinkedHashMap<>();
        props.put("spring.datasource.url", jdbc.toString());
        String userInfo = uri.getRawUserInfo();
        if (userInfo != null && !userInfo.isEmpty()) {
            int colon = userInfo.indexOf(':');
            props.put("spring.datasource.username", decode(colon < 0 ? userInfo : userInfo.substring(0, colon)));
            if (colon >= 0) props.put("spring.datasource.password", decode(userInfo.substring(colon + 1)));
        }
        return props;
    }

    private static String decode(String s) {
        return URLDecoder.decode(s.replace("+", "%2B"), StandardCharsets.UTF_8);
    }
}
