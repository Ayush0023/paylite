package com.paylite;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.paylite.support.IntegrationTest;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Map;
import org.junit.jupiter.api.Test;

class HistoryAndStatementTest extends IntegrationTest {
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @Test
    void historyIsNewestFirstAndPaged() throws Exception {
        Session a = register("Pager");
        for (int i = 1; i <= 5; i++) topup(a, i * 10);
        Res page = get(a, "/api/transactions?size=2&page=0");
        assertThat(page.body().get("totalElements").asInt()).isEqualTo(5);
        assertThat(page.body().get("totalPages").asInt()).isEqualTo(3);
        assertThat(page.body().at("/content/0/amount").asDouble()).isEqualTo(50);
        assertThat(get(a, "/api/transactions?size=2&page=2").body().at("/content/0/amount").asDouble()).isEqualTo(10);
    }

    @Test
    void filtersByTypeDirectionAmountAndSearch() throws Exception {
        Session a = register("Filter");
        Session neha = register("Neharika");
        Session raj = register("Rajveer");
        topup(a, 2000);
        topup(neha, 500);
        send(a, neha.handle(), 120);
        send(a, raj.handle(), 900);
        send(neha, a.handle(), 45);

        assertThat(get(a, "/api/transactions?type=TOPUP").body().get("totalElements").asInt()).isEqualTo(1);
        assertThat(get(a, "/api/transactions?direction=OUT").body().get("totalElements").asInt()).isEqualTo(2);
        assertThat(get(a, "/api/transactions?direction=IN").body().get("totalElements").asInt()).isEqualTo(2);
        assertThat(get(a, "/api/transactions?minAmount=100&maxAmount=1000").body().get("totalElements").asInt()).isEqualTo(2);

        JsonNode byName = get(a, "/api/transactions?q=neharika").body();
        assertThat(byName.get("totalElements").asInt()).isEqualTo(2);
        // Searching your own name doesn't match everything.
        assertThat(get(a, "/api/transactions?q=filter").body().get("totalElements").asInt()).isZero();

        String ref = get(a, "/api/transactions?q=rajveer").body().at("/content/0/reference").asText();
        assertThat(get(a, "/api/transactions?q=" + ref.toLowerCase()).body().get("totalElements").asInt()).isEqualTo(1);
    }

    @Test
    void dateFilterUsesIndiaDates() throws Exception {
        Session a = register("Dates");
        topup(a, 10);
        String today = LocalDate.now(IST).toString();
        String yesterday = LocalDate.now(IST).minusDays(1).toString();
        assertThat(get(a, "/api/transactions?from=" + today + "&to=" + today).body().get("totalElements").asInt()).isEqualTo(1);
        assertThat(get(a, "/api/transactions?to=" + yesterday).body().get("totalElements").asInt()).isZero();
    }

    @Test
    void statementAddsUp() throws Exception {
        Session a = register("Statement");
        Session b = register("StatementB");
        topup(a, 1000);
        send(a, b.handle(), 250);
        send(b, a.handle(), 40);
        post(a, "/api/wallet/withdraw", Map.of("amount", 90, "pin", "1234"));
        Res s = get(a, "/api/statements?month=" + YearMonth.now(IST));
        assertThat(s.num("openingBalance")).isZero();
        assertThat(s.num("totalIn")).isEqualTo(1040);
        assertThat(s.num("totalOut")).isEqualTo(340);
        assertThat(s.num("closingBalance")).isEqualTo(700).isEqualTo(balance(a));
        assertThat(s.body().get("count").asInt()).isEqualTo(4);
        assertThat(s.body().at("/transactions/0/type").asText()).isEqualTo("TOPUP");

        Res previous = get(a, "/api/statements?month=" + YearMonth.now(IST).minusMonths(1));
        assertThat(previous.body().get("count").asInt()).isZero();
    }

    @Test
    void csvStatementDownloadsAndIsSafeToOpen() throws Exception {
        Session a = register("Csv");
        Session b = register("CsvB");
        topup(a, 100);
        post(a, "/api/transfers", Map.of("recipient", b.handle(), "amount", 5, "note", "=HYPERLINK(\"x\")", "pin", "1234"));
        Res csv = get(a, "/api/statements/csv?month=" + YearMonth.now(IST));
        assertThat(csv.status()).isEqualTo(200);
        assertThat(csv.raw()).contains("Date,Reference,Type,Direction,Counterparty,Note,Amount,Balance after");
        assertThat(csv.raw()).contains("\"'=HYPERLINK(\"\"x\"\")\"");
        assertThat(csv.raw()).contains(",-5.00,95.00");
        assertThat(csv.raw()).contains("Closing balance,95.00");
    }

    @Test
    void dashboardSummarisesThisMonth() throws Exception {
        Session a = register("Dash");
        Session b = register("DashB");
        topup(a, 3000);
        post(a, "/api/transfers", Map.of("recipient", b.handle(), "amount", 500, "category", "RENT", "pin", "1234"));
        post(a, "/api/transfers", Map.of("recipient", b.handle(), "amount", 200, "pin", "1234"));
        Res d = get(a, "/api/dashboard");
        assertThat(d.num("balance")).isEqualTo(2300);
        assertThat(d.num("monthIn")).isEqualTo(3000);
        assertThat(d.num("monthOut")).isEqualTo(700);
        assertThat(d.body().get("months").size()).isEqualTo(6);
        assertThat(d.body().at("/months/5/month").asText()).isEqualTo(YearMonth.now(IST).toString());
        assertThat(d.body().at("/categories/0/category").asText()).isEqualTo("RENT");
        assertThat(d.body().at("/categories/1/category").asText()).isEqualTo("OTHER");
        assertThat(d.body().get("recent").size()).isEqualTo(3);
        assertThat(d.body().get("recentContacts").size()).isEqualTo(1);
    }
}
