package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PaymentsTest extends IntegrationTest {

    @Test
    void topupAddsMoneyAndIsRecorded() throws Exception {
        Session s = register("Top");
        Res r = topup(s, 2500.50);
        assertThat(r.status()).isEqualTo(201);
        assertThat(r.text("type")).isEqualTo("TOPUP");
        assertThat(r.text("direction")).isEqualTo("IN");
        assertThat(r.num("balanceAfter")).isEqualTo(2500.50);
        assertThat(r.text("reference")).matches("PL\\d{6}[A-Z2-9]{6}");
        assertThat(balance(s)).isEqualTo(2500.50);
    }

    @Test
    void amountLimitsAreValidated() throws Exception {
        Session s = register("Limits");
        Res tooBig = topup(s, 50000.01);
        assertThat(tooBig.code()).isEqualTo("VALIDATION_FAILED");
        assertThat(tooBig.body().at("/fieldErrors/amount").asText()).isEqualTo("must be at most 50000");
        assertThat(topup(s, 0.99).body().at("/fieldErrors/amount").asText()).isEqualTo("must be at least 1");
        assertThat(topup(s, 10.123).code()).isEqualTo("VALIDATION_FAILED");
        assertThat(post(s, "/api/wallet/topup", Map.of("amount", 100, "method", "BANK")).code()).isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void walletCannotHoldMoreThanTheCap() throws Exception {
        Session s = register("Cap");
        for (int i = 0; i < 4; i++) assertThat(topup(s, 50000).status()).isEqualTo(201);
        Res over = topup(s, 1);
        assertThat(over.code()).isEqualTo("LIMIT_EXCEEDED");
        assertThat(balance(s)).isEqualTo(200000);
    }

    @Test
    void topupWithSameIdempotencyKeyAddsMoneyOnce() throws Exception {
        Session s = register("IdemTop");
        var req = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/wallet/topup")
                .header("Authorization", "Bearer " + s.token()).header("Idempotency-Key", "same-key")
                .contentType("application/json").content("{\"amount\":700,\"method\":\"CARD\"}");
        Res first = call(req);
        Res second = call(req);
        assertThat(second.text("reference")).isEqualTo(first.text("reference"));
        assertThat(balance(s)).isEqualTo(700);
    }

    @Test
    void withdrawNeedsPinAndBalance() throws Exception {
        Session s = register("Withdraw");
        topup(s, 1000);
        assertThat(post(s, "/api/wallet/withdraw", Map.of("amount", 2000, "pin", "1234")).code()).isEqualTo("INSUFFICIENT_FUNDS");
        assertThat(post(s, "/api/wallet/withdraw", Map.of("amount", 100, "pin", "0000")).code()).isEqualTo("INVALID_PIN");
        Res ok = post(s, "/api/wallet/withdraw", Map.of("amount", 400, "pin", "1234"));
        assertThat(ok.status()).isEqualTo(201);
        assertThat(ok.text("type")).isEqualTo("WITHDRAWAL");
        assertThat(ok.text("method")).isEqualTo("BANK");
        assertThat(balance(s)).isEqualTo(600);
    }

    @Test
    void transferMovesMoneyAndBothSidesSeeIt() throws Exception {
        Session a = register("Sender");
        Session b = register("Receiver");
        topup(a, 1000);
        Res r = send(a, b.handle(), 250.75);
        assertThat(r.status()).isEqualTo(201);
        assertThat(r.text("direction")).isEqualTo("OUT");
        assertThat(r.body().at("/counterparty/id").asLong()).isEqualTo(b.id());
        assertThat(r.text("category")).isEqualTo("FOOD");
        assertThat(balance(a)).isEqualTo(749.25);
        assertThat(balance(b)).isEqualTo(250.75);

        Res seenByB = get(b, "/api/transactions/" + r.text("reference"));
        assertThat(seenByB.text("direction")).isEqualTo("IN");
        assertThat(seenByB.num("balanceAfter")).isEqualTo(250.75);
        assertThat(seenByB.body().at("/counterparty/id").asLong()).isEqualTo(a.id());
    }

    @Test
    void recipientCanBeEmailPhoneOrHandleWithoutSuffix() throws Exception {
        Session a = register("Finder");
        Session b = register("Target");
        topup(a, 100);
        assertThat(send(a, b.email(), 1).status()).isEqualTo(201);
        assertThat(send(a, "+91 " + b.phone(), 1).status()).isEqualTo(201);
        assertThat(send(a, b.handle().replace("@paylite", ""), 1).status()).isEqualTo(201);
        assertThat(balance(b)).isEqualTo(3);
    }

    @Test
    void transferRefusals() throws Exception {
        Session a = register("Refused");
        Session b = register("Other");
        topup(a, 100);
        assertThat(send(a, b.handle(), 500).code()).isEqualTo("INSUFFICIENT_FUNDS");
        assertThat(send(a, a.handle(), 10).code()).isEqualTo("SELF_TRANSFER");
        Res unknown = send(a, "ghost@nowhere.dev", 10);
        assertThat(unknown.status()).isEqualTo(404);
        assertThat(unknown.code()).isEqualTo("NOT_FOUND");
        assertThat(balance(a)).isEqualTo(100);
    }

    @Test
    void threeWrongPinsLockThePin() throws Exception {
        Session a = register("Locked");
        Session b = register("Payee");
        topup(a, 100);
        Res first = send(a, b.handle(), 10, "1111", null);
        assertThat(first.code()).isEqualTo("INVALID_PIN");
        assertThat(first.text("message")).contains("2 tries left");
        assertThat(send(a, b.handle(), 10, "2222", null).text("message")).contains("1 try left");
        Res third = send(a, b.handle(), 10, "3333", null);
        assertThat(third.status()).isEqualTo(423);
        assertThat(third.code()).isEqualTo("PIN_LOCKED");
        // Even the right PIN is refused while locked.
        assertThat(send(a, b.handle(), 10, "1234", null).code()).isEqualTo("PIN_LOCKED");
        assertThat(balance(a)).isEqualTo(100);
    }

    @Test
    void rightPinResetsTheWrongCount() throws Exception {
        Session a = register("Reset");
        Session b = register("Payee");
        topup(a, 100);
        send(a, b.handle(), 1, "0000", null);
        send(a, b.handle(), 1, "0000", null);
        assertThat(send(a, b.handle(), 1, "1234", null).status()).isEqualTo(201);
        assertThat(send(a, b.handle(), 1, "0000", null).text("message")).contains("2 tries left");
    }

    @Test
    void sameIdempotencyKeyNeverChargesTwice() throws Exception {
        Session a = register("Idem");
        Session b = register("IdemTo");
        topup(a, 1000);
        Res first = send(a, b.handle(), 300, "1234", "pay-123");
        Res again = send(a, b.handle(), 300, "1234", "pay-123");
        assertThat(again.status()).isEqualTo(201);
        assertThat(again.text("reference")).isEqualTo(first.text("reference"));
        assertThat(balance(a)).isEqualTo(700);
        assertThat(balance(b)).isEqualTo(300);
        assertThat(send(a, b.handle(), 999, "1234", "pay-123").code()).isEqualTo("INVALID_STATE");
    }

    @Test
    void dailyOutgoingLimitIsEnforced() throws Exception {
        Session a = register("Daily");
        Session b = register("DailyB");
        Session c = register("DailyC");
        for (int i = 0; i < 3; i++) topup(a, 50000);
        assertThat(send(a, b.handle(), 50000).status()).isEqualTo(201);
        assertThat(send(a, c.handle(), 50000).status()).isEqualTo(201);
        Res over = send(a, b.handle(), 1);
        assertThat(over.code()).isEqualTo("LIMIT_EXCEEDED");
        assertThat(post(a, "/api/wallet/withdraw", Map.of("amount", 1, "pin", "1234")).code()).isEqualTo("LIMIT_EXCEEDED");
        assertThat(get(a, "/api/wallet").num("spentToday")).isEqualTo(100000);
    }

    @Test
    void receiverWalletCapIsChecked() throws Exception {
        Session rich = register("Rich");
        Session sender = register("Small");
        for (int i = 0; i < 4; i++) topup(rich, 50000);
        topup(sender, 100);
        assertThat(send(sender, rich.handle(), 10).code()).isEqualTo("LIMIT_EXCEEDED");
        assertThat(balance(sender)).isEqualTo(100);
    }

    @Test
    void someoneElsesTransactionIsNotFound() throws Exception {
        Session a = register("Private");
        Session b = register("PrivateB");
        Session stranger = register("Stranger");
        topup(a, 50);
        String ref = send(a, b.handle(), 5).text("reference");
        assertThat(get(stranger, "/api/transactions/" + ref).status()).isEqualTo(404);
    }
}
