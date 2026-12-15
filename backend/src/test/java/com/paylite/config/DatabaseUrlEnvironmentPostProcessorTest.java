package com.paylite.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class DatabaseUrlEnvironmentPostProcessorTest {

    @Test
    void neonUrlBecomesJdbcUrlWithSeparateCredentials() {
        Map<String, Object> p = DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties(
                "postgresql://alex:AbC123xyz@ep-cool-name-123456.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require");
        assertThat(p).containsEntry("spring.datasource.url",
                        "jdbc:postgresql://ep-cool-name-123456.us-east-2.aws.neon.tech/neondb?sslmode=require")
                .containsEntry("spring.datasource.username", "alex")
                .containsEntry("spring.datasource.password", "AbC123xyz");
    }

    @Test
    void postgresSchemeWithPortAndEncodedPassword() {
        Map<String, Object> p = DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties("postgres://bob:p%40ss%2Bw0rd@db.example.com:6543/paylite");
        assertThat(p).containsEntry("spring.datasource.url", "jdbc:postgresql://db.example.com:6543/paylite")
                .containsEntry("spring.datasource.username", "bob")
                .containsEntry("spring.datasource.password", "p@ss+w0rd");
    }

    @Test
    void jdbcUrlOrMissingUrlIsLeftAlone() {
        assertThat(DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties("jdbc:postgresql://localhost:5432/paylite")).isEmpty();
        assertThat(DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties(null)).isEmpty();
    }

    @Test
    void environmentGetsJdbcSettingsOnlyForPostgresUrls() {
        MockEnvironment neon = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgresql://u:pw@host.neon.tech/db?sslmode=require")
                .withProperty("spring.datasource.url", "${DATABASE_URL:jdbc:postgresql://localhost:5432/paylite}");
        new DatabaseUrlEnvironmentPostProcessor().postProcessEnvironment(neon, null);
        assertThat(neon.getProperty("spring.datasource.url")).isEqualTo("jdbc:postgresql://host.neon.tech/db?sslmode=require");
        assertThat(neon.getProperty("spring.datasource.username")).isEqualTo("u");

        MockEnvironment local = new MockEnvironment()
                .withProperty("DATABASE_URL", "jdbc:postgresql://db:5432/paylite")
                .withProperty("spring.datasource.url", "${DATABASE_URL}");
        new DatabaseUrlEnvironmentPostProcessor().postProcessEnvironment(local, null);
        assertThat(local.getProperty("spring.datasource.url")).isEqualTo("jdbc:postgresql://db:5432/paylite");
    }
}
