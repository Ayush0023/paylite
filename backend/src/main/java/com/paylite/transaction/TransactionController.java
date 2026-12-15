package com.paylite.transaction;

import com.paylite.common.PageResponse;
import com.paylite.security.AuthUser;
import com.paylite.transaction.TransactionDtos.Direction;
import com.paylite.transaction.TransactionDtos.TransactionView;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class TransactionController {
    private final TransactionService service;
    private final Clock clock;

    public TransactionController(TransactionService service, Clock clock) {
        this.service = service;
        this.clock = clock;
    }

    @GetMapping("/transactions")
    public PageResponse<TransactionView> list(@AuthenticationPrincipal AuthUser me,
                                              @RequestParam(required = false) String q,
                                              @RequestParam(required = false) TxType type,
                                              @RequestParam(required = false) Direction direction,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                              @RequestParam(required = false) BigDecimal minAmount,
                                              @RequestParam(required = false) BigDecimal maxAmount,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return service.history(me.id(), q, type, direction, from, to, minAmount, maxAmount, page, size);
    }

    @GetMapping("/transactions/{reference}")
    public TransactionView one(@AuthenticationPrincipal AuthUser me, @PathVariable String reference) {
        return service.one(me.id(), reference);
    }

    @GetMapping("/statements")
    public TransactionService.Statement statement(@AuthenticationPrincipal AuthUser me,
                                                  @RequestParam(required = false) YearMonth month) {
        return service.statement(me.id(), month == null ? YearMonth.now(clock) : month);
    }

    @GetMapping("/statements/csv")
    public ResponseEntity<String> statementCsv(@AuthenticationPrincipal AuthUser me,
                                               @RequestParam(required = false) YearMonth month) {
        YearMonth m = month == null ? YearMonth.now(clock) : month;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"paylite-statement-" + m + ".csv\"")
                .contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8))
                .body(service.statementCsv(me.id(), m));
    }

    @GetMapping("/dashboard")
    public TransactionService.Dashboard dashboard(@AuthenticationPrincipal AuthUser me) {
        return service.dashboard(me.id());
    }
}
