package com.paylite;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

// No default in-memory user: people sign in with JWTs issued by AuthController.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
public class PayLiteApplication {
    public static void main(String[] args) {
        SpringApplication.run(PayLiteApplication.class, args);
    }
}
