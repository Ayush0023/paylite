package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

class AuthAndProfileTest extends IntegrationTest {

    @Test
    void registerGivesTokenAndEmptyWallet() throws Exception {
        Session s = register("Asha");
        Res me = get(s, "/api/me");
        assertThat(me.status()).isEqualTo(200);
        assertThat(me.text("handle")).startsWith("asha").endsWith("@paylite");
        assertThat(me.body().at("/wallet/balance").asDouble()).isZero();
        assertThat(me.body().at("/wallet/status").asText()).isEqualTo("ACTIVE");
        assertThat(me.body().has("passwordHash")).isFalse();
    }

    @Test
    void duplicateEmailAndPhoneAreRefused() throws Exception {
        Session s = register("Dup");
        Res sameEmail = post(null, "/api/auth/register", Map.of("fullName", "Other", "email", s.email().toUpperCase(),
                "phone", uniquePhone(), "password", "Secret123", "pin", "1111"));
        assertThat(sameEmail.status()).isEqualTo(409);
        assertThat(sameEmail.code()).isEqualTo("EMAIL_TAKEN");
        Res samePhone = post(null, "/api/auth/register", Map.of("fullName", "Other", "email", "fresh" + System.nanoTime() + "@x.dev",
                "phone", s.phone(), "password", "Secret123", "pin", "1111"));
        assertThat(samePhone.code()).isEqualTo("PHONE_TAKEN");
    }

    @Test
    void registrationValidatesEveryField() throws Exception {
        Res r = post(null, "/api/auth/register", Map.of("fullName", "A", "email", "not-an-email",
                "phone", "12345", "password", "short", "pin", "12a4"));
        assertThat(r.status()).isEqualTo(400);
        assertThat(r.code()).isEqualTo("VALIDATION_FAILED");
        assertThat(r.body().get("fieldErrors").fieldNames()).toIterable()
                .contains("fullName", "email", "phone", "password", "pin");
    }

    @Test
    void loginWorksWithEmailOrPhoneAndRejectsWrongPassword() throws Exception {
        Session s = register("Login");
        assertThat(post(null, "/api/auth/login", Map.of("identifier", s.email(), "password", "Secret123")).status()).isEqualTo(200);
        assertThat(post(null, "/api/auth/login", Map.of("identifier", s.phone(), "password", "Secret123")).status()).isEqualTo(200);
        Res wrong = post(null, "/api/auth/login", Map.of("identifier", s.email(), "password", "Wrong1234"));
        assertThat(wrong.status()).isEqualTo(401);
        assertThat(wrong.code()).isEqualTo("BAD_CREDENTIALS");
        Res nobody = post(null, "/api/auth/login", Map.of("identifier", "nobody@x.dev", "password", "Secret123"));
        assertThat(nobody.code()).isEqualTo("BAD_CREDENTIALS");
    }

    @Test
    void protectedEndpointsNeedAValidToken() throws Exception {
        assertThat(call(MockMvcRequestBuilders.get("/api/me")).status()).isEqualTo(401);
        Res tampered = call(MockMvcRequestBuilders.get("/api/me").header("Authorization", "Bearer abc.def.ghi"));
        assertThat(tampered.status()).isEqualTo(401);
        assertThat(tampered.code()).isEqualTo("UNAUTHORIZED");
    }

    @Test
    void updateNameAndChangePassword() throws Exception {
        Session s = register("Rename");
        assertThat(put(s, "/api/me", Map.of("fullName", "Renamed Person")).text("fullName")).isEqualTo("Renamed Person");

        Res wrongCurrent = post(s, "/api/me/password", Map.of("currentPassword", "Nope1234", "newPassword", "NewPass123"));
        assertThat(wrongCurrent.status()).isEqualTo(400);
        assertThat(wrongCurrent.code()).isEqualTo("BAD_CREDENTIALS");

        assertThat(post(s, "/api/me/password", Map.of("currentPassword", "Secret123", "newPassword", "NewPass123")).status()).isEqualTo(204);
        assertThat(post(null, "/api/auth/login", Map.of("identifier", s.email(), "password", "Secret123")).status()).isEqualTo(401);
        assertThat(post(null, "/api/auth/login", Map.of("identifier", s.email(), "password", "NewPass123")).status()).isEqualTo(200);
    }

    @Test
    void changePinNeedsPasswordAndNewPinWorks() throws Exception {
        Session a = register("PinA");
        Session b = register("PinB");
        topup(a, 500);
        assertThat(post(a, "/api/me/pin", Map.of("password", "bad", "newPin", "9999")).code()).isEqualTo("BAD_CREDENTIALS");
        assertThat(post(a, "/api/me/pin", Map.of("password", "Secret123", "newPin", "9999")).status()).isEqualTo(204);
        assertThat(send(a, b.handle(), 10, "1234", null).code()).isEqualTo("INVALID_PIN");
        assertThat(send(a, b.handle(), 10, "9999", null).status()).isEqualTo(201);
    }

    @Test
    void lookupFindsOthersButNeverYouOrAdmins() throws Exception {
        Session me = register("Zoravar");
        Session other = register("Zoravar");
        admin();
        Res r = get(me, "/api/users/lookup?q=zoravar");
        assertThat(r.body().findValuesAsText("id")).contains(String.valueOf(other.id())).doesNotContain(String.valueOf(me.id()));
        assertThat(r.body().findValuesAsText("fullName")).doesNotContain("Test Admin");
        assertThat(r.body().get(0).get("maskedPhone").asText()).startsWith("******");
        assertThat(get(me, "/api/users/lookup?q=admin").body().size()).isZero();
    }
}
