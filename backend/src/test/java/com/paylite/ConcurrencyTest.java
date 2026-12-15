package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.paylite.support.IntegrationTest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;

/** Many payments at the same moment must never create or lose money. */
class ConcurrencyTest extends IntegrationTest {

    @Test
    void parallelTransfersNeverOverspend() throws Exception {
        Session a = register("Busy");
        Session b = register("BusyTo");
        topup(a, 1000);
        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<Res>> results = new ArrayList<>();
        for (int i = 0; i < 20; i++) results.add(pool.submit(() -> send(a, b.handle(), 100)));
        int ok = 0, broke = 0;
        for (Future<Res> f : results) {
            Res r = f.get(60, TimeUnit.SECONDS);
            if (r.status() == 201) ok++;
            else if ("INSUFFICIENT_FUNDS".equals(r.code())) broke++;
        }
        pool.shutdown();
        assertThat(ok).isEqualTo(10);
        assertThat(broke).isEqualTo(10);
        assertThat(balance(a)).isZero();
        assertThat(balance(b)).isEqualTo(1000);
    }

    @Test
    void paymentsInBothDirectionsDoNotDeadlock() throws Exception {
        Session a = register("Ping");
        Session b = register("Pong");
        topup(a, 5000);
        topup(b, 5000);
        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<Res>> results = new ArrayList<>();
        for (int i = 0; i < 16; i++) {
            boolean even = i % 2 == 0;
            results.add(pool.submit(() -> even ? send(a, b.handle(), 50) : send(b, a.handle(), 30)));
        }
        for (Future<Res> f : results) assertThat(f.get(60, TimeUnit.SECONDS).status()).isEqualTo(201);
        pool.shutdown();
        assertThat(balance(a) + balance(b)).isEqualTo(10000);
        assertThat(balance(a)).isEqualTo(5000 - 8 * 50 + 8 * 30);
    }

    @Test
    void sameIdempotencyKeySentTogetherMovesMoneyOnce() throws Exception {
        Session a = register("Twice");
        Session b = register("TwiceTo");
        topup(a, 1000);
        ExecutorService pool = Executors.newFixedThreadPool(4);
        List<Future<Res>> results = new ArrayList<>();
        for (int i = 0; i < 4; i++) results.add(pool.submit(() -> send(a, b.handle(), 200, "1234", "double-click")));
        java.util.Set<String> refs = new java.util.HashSet<>();
        for (Future<Res> f : results) {
            Res r = f.get(60, TimeUnit.SECONDS);
            assertThat(r.status()).isEqualTo(201);
            refs.add(r.text("reference"));
        }
        pool.shutdown();
        assertThat(refs).hasSize(1);
        assertThat(balance(a)).isEqualTo(800);
    }

    @Test
    void twoAdminsReversingTogetherSendMoneyBackOnce() throws Exception {
        Session a = register("Rev");
        Session b = register("RevTo");
        Session admin = admin();
        topup(a, 1000);
        String ref = send(a, b.handle(), 300).text("reference");
        ExecutorService pool = Executors.newFixedThreadPool(4);
        List<Future<Res>> results = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            results.add(pool.submit(() -> post(admin, "/api/admin/transactions/" + ref + "/reverse",
                    java.util.Map.of("reason", "Duplicate"))));
        }
        int ok = 0;
        for (Future<Res> f : results) {
            Res r = f.get(60, TimeUnit.SECONDS);
            if (r.status() == 200 || r.status() == 201) ok++;
            else assertThat(r.code()).isEqualTo("INVALID_STATE");
        }
        pool.shutdown();
        assertThat(ok).isEqualTo(1);
        assertThat(balance(a)).isEqualTo(1000);
        assertThat(balance(b)).isEqualTo(0);
    }
}
