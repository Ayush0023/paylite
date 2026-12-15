package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AdminTest extends IntegrationTest {

    @Test
    void ordinaryUsersCannotOpenAdminPages() throws Exception {
        Session user = register("Curious");
        for (String path : new String[] {"/api/admin/stats", "/api/admin/users", "/api/admin/transactions"}) {
            Res r = get(user, path);
            assertThat(r.status()).isEqualTo(403);
            assertThat(r.code()).isEqualTo("FORBIDDEN");
        }
        assertThat(post(user, "/api/admin/users/" + user.id() + "/freeze", null).status()).isEqualTo(403);
    }

    @Test
    void statsCountUsersAndTodaysVolume() throws Exception {
        Session admin = admin();
        Res before = get(admin, "/api/admin/stats");
        Session a = register("StatA");
        Session b = register("StatB");
        topup(a, 1000);
        send(a, b.handle(), 300);
        Res after = get(admin, "/api/admin/stats");
        assertThat(after.num("users") - before.num("users")).isEqualTo(2);
        assertThat(after.num("todayVolume") - before.num("todayVolume")).isEqualTo(1300);
        assertThat(after.num("todayCount") - before.num("todayCount")).isEqualTo(2);
        assertThat(after.body().get("days").size()).isEqualTo(7);
    }

    @Test
    void freezingAWalletStopsMoneyBothWays() throws Exception {
        Session admin = admin();
        Session a = register("Frozen");
        Session b = register("Friend");
        topup(a, 500);
        topup(b, 500);
        Res frozen = post(admin, "/api/admin/users/" + a.id() + "/freeze", null);
        assertThat(frozen.text("walletStatus")).isEqualTo("FROZEN");
        assertThat(send(a, b.handle(), 10).code()).isEqualTo("WALLET_FROZEN");
        assertThat(send(b, a.handle(), 10).code()).isEqualTo("WALLET_FROZEN");
        assertThat(topup(a, 10).code()).isEqualTo("WALLET_FROZEN");
        assertThat(post(admin, "/api/admin/users/" + a.id() + "/freeze", null).code()).isEqualTo("INVALID_STATE");

        assertThat(post(admin, "/api/admin/users/" + a.id() + "/unfreeze", null).text("walletStatus")).isEqualTo("ACTIVE");
        assertThat(send(a, b.handle(), 10).status()).isEqualTo(201);
    }

    @Test
    void adminsCannotBeFrozen() throws Exception {
        Session admin = admin();
        assertThat(post(admin, "/api/admin/users/" + admin.id() + "/freeze", null).code()).isEqualTo("INVALID_STATE");
    }

    @Test
    void reversalSendsMoneyBackOnce() throws Exception {
        Session admin = admin();
        Session a = register("Oops");
        Session b = register("OopsTo");
        topup(a, 1000);
        String ref = send(a, b.handle(), 400).text("reference");

        Res r = post(admin, "/api/admin/transactions/" + ref + "/reverse", Map.of("reason", "Paid twice by mistake"));
        assertThat(r.status()).isEqualTo(200);
        assertThat(r.text("status")).isEqualTo("REVERSED");
        assertThat(balance(a)).isEqualTo(1000);
        assertThat(balance(b)).isZero();

        Res history = get(a, "/api/transactions?type=REVERSAL");
        assertThat(history.body().at("/content/0/direction").asText()).isEqualTo("IN");
        assertThat(history.body().at("/content/0/note").asText()).contains(ref).contains("Paid twice by mistake");
        assertThat(post(admin, "/api/admin/transactions/" + ref + "/reverse", Map.of("reason", "again")).code()).isEqualTo("INVALID_STATE");
    }

    @Test
    void reversalNeedsReceiverBalanceAndATransfer() throws Exception {
        Session admin = admin();
        Session a = register("Spent");
        Session b = register("SpentTo");
        Session c = register("SpentOn");
        topup(a, 500);
        String ref = send(a, b.handle(), 300).text("reference");
        send(b, c.handle(), 250);
        assertThat(post(admin, "/api/admin/transactions/" + ref + "/reverse", Map.of("reason", "x")).code()).isEqualTo("INSUFFICIENT_FUNDS");

        String topupRef = get(a, "/api/transactions?type=TOPUP").body().at("/content/0/reference").asText();
        assertThat(post(admin, "/api/admin/transactions/" + topupRef + "/reverse", Map.of("reason", "x")).code()).isEqualTo("INVALID_STATE");
        assertThat(post(admin, "/api/admin/transactions/" + ref + "/reverse", Map.of("reason", "")).code()).isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void adminListsAndSearches() throws Exception {
        Session admin = admin();
        Session a = register("Searchable");
        Session b = register("Findme");
        topup(a, 100);
        send(a, b.handle(), 7);
        Res users = get(admin, "/api/admin/users?q=" + a.email());
        assertThat(users.body().get("totalElements").asInt()).isEqualTo(1);
        assertThat(users.body().at("/content/0/balance").asDouble()).isEqualTo(93);
        Res txns = get(admin, "/api/admin/transactions?type=TRANSFER&q=" + b.handle());
        assertThat(txns.body().get("totalElements").asInt()).isEqualTo(1);
        assertThat(txns.body().at("/content/0/from/id").asLong()).isEqualTo(a.id());
        assertThat(txns.body().at("/content/0/to/id").asLong()).isEqualTo(b.id());
    }
}
