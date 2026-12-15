package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.support.IntegrationTest;
import com.paylite.transaction.Transaction;
import com.paylite.transaction.TransactionRepository;
import com.paylite.transaction.TxType;
import com.paylite.wallet.Wallet;
import com.paylite.wallet.WalletRepository;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

/** Loads the demo data into its own fresh database and checks that every balance adds up. */
@ActiveProfiles({"test", "demo"})
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:paylite_demo;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class DemoDataTest extends IntegrationTest {
    @Autowired TransactionRepository transactions;
    @Autowired WalletRepository wallets;

    @Test
    void demoUserCanLogInAndHasHistory() throws Exception {
        Res login = post(null, "/api/auth/login", Map.of("identifier", "demo@paylite.dev", "password", "Demo@1234"));
        assertThat(login.status()).isEqualTo(200);
        Session demoUser = new Session(login.body().at("/user/id").asLong(), login.text("token"), null, null, null);
        assertThat(get(demoUser, "/api/transactions").body().get("totalElements").asInt()).isGreaterThan(50);
        assertThat(get(demoUser, "/api/contacts").body().size()).isEqualTo(4);
        assertThat(get(demoUser, "/api/requests?box=incoming").body().size()).isGreaterThanOrEqualTo(2);
        assertThat(post(null, "/api/auth/login", Map.of("identifier", "admin@paylite.dev", "password", "Admin@1234")).body()
                .at("/user/role").asText()).isEqualTo("ADMIN");
    }

    @Test
    @Transactional
    void everyWalletMatchesItsHistory() {
        Map<Long, BigDecimal> computed = new HashMap<>();
        BigDecimal in = BigDecimal.ZERO, out = BigDecimal.ZERO;
        List<Transaction> all = new ArrayList<>(transactions.findAll());
        all.sort(Comparator.comparing(Transaction::getCreatedAt).thenComparing(Transaction::getId));
        for (Transaction t : all) {
            if (t.getFromWallet() != null) {
                BigDecimal after = computed.getOrDefault(t.getFromWallet().getId(), BigDecimal.ZERO).subtract(t.getAmount());
                assertThat(after).isEqualByComparingTo(t.getFromBalanceAfter());
                computed.put(t.getFromWallet().getId(), after);
            }
            if (t.getToWallet() != null) {
                BigDecimal after = computed.getOrDefault(t.getToWallet().getId(), BigDecimal.ZERO).add(t.getAmount());
                assertThat(after).isEqualByComparingTo(t.getToBalanceAfter());
                computed.put(t.getToWallet().getId(), after);
            }
            if (t.getType() == TxType.TOPUP) in = in.add(t.getAmount());
            if (t.getType() == TxType.WITHDRAWAL) out = out.add(t.getAmount());
        }
        BigDecimal total = BigDecimal.ZERO;
        for (Wallet w : wallets.findAll()) {
            assertThat(w.getBalance()).isEqualByComparingTo(computed.getOrDefault(w.getId(), BigDecimal.ZERO));
            assertThat(w.getBalance().signum()).isGreaterThanOrEqualTo(0);
            total = total.add(w.getBalance());
        }
        // Money is only created by top-ups and only leaves by withdrawals.
        assertThat(total).isEqualByComparingTo(in.subtract(out));
    }
}
