package com.paylite.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** One clock for the whole app, in India time, so "today" and "this month" mean the same thing everywhere. Tests can replace it. */
@Configuration
public class TimeConfig {
    @Bean
    Clock clock(PayLiteProperties props) {
        return Clock.system(ZoneId.of(props.zone()));
    }
}
