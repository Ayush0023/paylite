package com.paylite.transaction;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import org.springframework.stereotype.Component;

/** References like PL261215K7QX3M: date + 6 characters with no look-alikes (no 0/O, 1/I). */
@Component
public class ReferenceGenerator {
    private static final String CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyMMdd");
    private final SecureRandom random = new SecureRandom();
    private final TransactionRepository transactions;
    private final Clock clock;

    public ReferenceGenerator(TransactionRepository transactions, Clock clock) {
        this.transactions = transactions;
        this.clock = clock;
    }

    public String next() {
        return next(LocalDate.now(clock));
    }

    public String next(LocalDate date) {
        while (true) {
            StringBuilder sb = new StringBuilder("PL").append(DATE.format(date));
            for (int i = 0; i < 6; i++) sb.append(CHARS.charAt(random.nextInt(CHARS.length())));
            String ref = sb.toString();
            if (!transactions.existsByReference(ref)) return ref;
        }
    }
}
