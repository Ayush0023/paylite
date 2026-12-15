package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;

class RequestsAndContactsTest extends IntegrationTest {

    private Res ask(Session requester, Session payer, double amount) throws Exception {
        return post(requester, "/api/requests", Map.of("payer", payer.handle(), "amount", amount, "note", "Movie tickets"));
    }

    @Test
    void payingARequestMovesMoneyAndLinksTheTransaction() throws Exception {
        Session asker = register("Asker");
        Session payer = register("Payer");
        topup(payer, 1000);
        Res req = ask(asker, payer, 350);
        assertThat(req.status()).isEqualTo(201);
        assertThat(req.text("status")).isEqualTo("PENDING");
        assertThat(get(payer, "/api/requests?box=incoming").body().get(0).get("id").asLong()).isEqualTo(req.body().get("id").asLong());
        assertThat(get(asker, "/api/requests?box=outgoing").body().size()).isEqualTo(1);

        Res paid = post(payer, "/api/requests/" + req.body().get("id").asLong() + "/pay", Map.of("pin", "1234"));
        assertThat(paid.text("status")).isEqualTo("PAID");
        assertThat(paid.text("transactionReference")).startsWith("PL");
        assertThat(balance(payer)).isEqualTo(650);
        assertThat(balance(asker)).isEqualTo(350);
        assertThat(get(asker, "/api/transactions/" + paid.text("transactionReference")).text("note")).isEqualTo("Movie tickets");
    }

    @Test
    void aRequestCanOnlyBePaidOnceAndOnlyByThePayer() throws Exception {
        Session asker = register("Once");
        Session payer = register("OncePayer");
        Session stranger = register("Nosy");
        topup(payer, 1000);
        topup(stranger, 1000);
        long id = ask(asker, payer, 100).body().get("id").asLong();
        assertThat(post(stranger, "/api/requests/" + id + "/pay", Map.of("pin", "1234")).status()).isEqualTo(403);
        assertThat(post(asker, "/api/requests/" + id + "/pay", Map.of("pin", "1234")).code()).isEqualTo("FORBIDDEN");
        assertThat(post(payer, "/api/requests/" + id + "/pay", Map.of("pin", "1234")).status()).isEqualTo(200);
        Res again = post(payer, "/api/requests/" + id + "/pay", Map.of("pin", "1234"));
        assertThat(again.status()).isEqualTo(409);
        assertThat(again.code()).isEqualTo("INVALID_STATE");
        assertThat(balance(payer)).isEqualTo(900);
    }

    @Test
    void declineAndCancel() throws Exception {
        Session asker = register("Decl");
        Session payer = register("DeclPayer");
        long first = ask(asker, payer, 10).body().get("id").asLong();
        long second = ask(asker, payer, 20).body().get("id").asLong();
        assertThat(post(asker, "/api/requests/" + first + "/decline", null).status()).isEqualTo(403);
        assertThat(post(payer, "/api/requests/" + first + "/decline", null).text("status")).isEqualTo("DECLINED");
        assertThat(post(payer, "/api/requests/" + second + "/cancel", null).status()).isEqualTo(403);
        assertThat(post(asker, "/api/requests/" + second + "/cancel", null).text("status")).isEqualTo("CANCELLED");
        assertThat(post(asker, "/api/requests/" + second + "/cancel", null).code()).isEqualTo("INVALID_STATE");
    }

    @Test
    void cannotRequestFromYourself() throws Exception {
        Session me = register("SelfAsk");
        assertThat(ask(me, me, 10).code()).isEqualTo("SELF_TRANSFER");
    }

    @Test
    void contactsAddListAndRemove() throws Exception {
        Session me = register("Contacts");
        Session friend = register("Friend");
        Res added = post(me, "/api/contacts", Map.of("identifier", friend.phone(), "nickname", "Bestie"));
        assertThat(added.status()).isEqualTo(201);
        assertThat(added.body().at("/user/id").asLong()).isEqualTo(friend.id());
        assertThat(post(me, "/api/contacts", Map.of("identifier", friend.email())).code()).isEqualTo("INVALID_STATE");
        assertThat(post(me, "/api/contacts", Map.of("identifier", me.handle())).code()).isEqualTo("SELF_TRANSFER");
        assertThat(get(me, "/api/contacts").body().get(0).get("nickname").asText()).isEqualTo("Bestie");

        Session other = register("NotOwner");
        long id = added.body().get("id").asLong();
        assertThat(delete(other, "/api/contacts/" + id).status()).isEqualTo(404);
        assertThat(delete(me, "/api/contacts/" + id).status()).isEqualTo(204);
        assertThat(get(me, "/api/contacts").body().size()).isZero();
    }
}
