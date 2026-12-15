package com.paylite.support;


import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.paylite.user.Role;
import com.paylite.user.UserService;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/**
 * Base for API tests: boots the whole app on H2 and talks to it over HTTP (MockMvc).
 * Every test creates its own fresh users, so tests never depend on each other.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTest {
    private static final AtomicLong SEQ = new AtomicLong(System.nanoTime() % 50_000_000L);

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper json;
    @Autowired protected UserService userService;

    /** A signed-in test person. */
    public record Session(Long id, String token, String email, String phone, String handle) {}

    /** The result of one call: HTTP status plus the JSON body. */
    public record Res(int status, JsonNode body, String raw) {
        public String code() { return body == null || body.get("code") == null ? null : body.get("code").asText(); }
        public double num(String field) { return body.get(field).asDouble(); }
        public String text(String field) { return body.get(field).asText(); }
    }

    protected static String uniquePhone() {
        return "9" + String.format("%09d", SEQ.incrementAndGet() % 1_000_000_000L);
    }

    protected Session register(String name) throws Exception {
        String n = name.toLowerCase() + SEQ.incrementAndGet();
        String email = n + "@test.dev";
        String phone = uniquePhone();
        Res r = post(null, "/api/auth/register", Map.of("fullName", name + " Test", "email", email, "phone", phone,
                "password", "Secret123", "pin", "1234"));
        if (r.status() != 201) throw new IllegalStateException("register failed: " + r.raw());
        JsonNode u = r.body().get("user");
        return new Session(u.get("id").asLong(), r.text("token"), email, phone, u.get("handle").asText());
    }

    protected Session admin() throws Exception {
        String email = "admin" + SEQ.incrementAndGet() + "@test.dev";
        userService.createUser("Test Admin", email, uniquePhone(), "Admin1234", "4321", Role.ADMIN);
        Res r = post(null, "/api/auth/login", Map.of("identifier", email, "password", "Admin1234"));
        JsonNode u = r.body().get("user");
        return new Session(u.get("id").asLong(), r.text("token"), email, u.get("phone").asText(), u.get("handle").asText());
    }

    protected Res topup(Session s, double amount) throws Exception {
        return post(s, "/api/wallet/topup", Map.of("amount", amount, "method", "UPI"));
    }

    protected Res send(Session from, String recipient, double amount) throws Exception {
        return send(from, recipient, amount, "1234", null);
    }

    protected Res send(Session from, String recipient, double amount, String pin, String idempotencyKey) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("recipient", recipient);
        body.put("amount", amount);
        body.put("note", "Test payment");
        body.put("category", "FOOD");
        body.put("pin", pin);
        MockHttpServletRequestBuilder req = auth(MockMvcRequestBuilders.post("/api/transfers"), from)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
        if (idempotencyKey != null) req.header("Idempotency-Key", idempotencyKey);
        return call(req);
    }

    protected double balance(Session s) throws Exception {
        return get(s, "/api/wallet").num("balance");
    }

    protected Res get(Session s, String path) throws Exception {
        return call(auth(MockMvcRequestBuilders.get(path), s));
    }

    protected Res post(Session s, String path, Object body) throws Exception {
        MockHttpServletRequestBuilder req = auth(MockMvcRequestBuilders.post(path), s);
        if (body != null) req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
        return call(req);
    }

    protected Res put(Session s, String path, Object body) throws Exception {
        return call(auth(MockMvcRequestBuilders.put(path), s).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)));
    }

    protected Res delete(Session s, String path) throws Exception {
        return call(auth(MockMvcRequestBuilders.delete(path), s));
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder req, Session s) {
        return s == null ? req : req.header("Authorization", "Bearer " + s.token());
    }

    protected Res call(MockHttpServletRequestBuilder req) throws Exception {
        MvcResult r = mvc.perform(req).andReturn();
        String raw = r.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        JsonNode body = null;
        if (raw != null && !raw.isBlank() && raw.trim().matches("(?s)^[\\[{].*")) {
            body = json.readTree(raw);
        }
        return new Res(r.getResponse().getStatus(), body, raw);
    }
}
