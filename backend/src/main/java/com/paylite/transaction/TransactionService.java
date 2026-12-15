package com.paylite.transaction;

import com.paylite.common.ApiException;
import com.paylite.common.PageResponse;
import com.paylite.transaction.TransactionDtos.Direction;
import com.paylite.transaction.TransactionDtos.TransactionView;
import com.paylite.transaction.TransactionSpecs.Filter;
import com.paylite.user.UserDtos.UserLite;
import com.paylite.wallet.Wallet;
import com.paylite.wallet.WalletService;
import java.math.BigDecimal;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** History, statements and the dashboard: everything that reads money movements for one person. */
@Service
@Transactional(readOnly = true)
public class TransactionService {
    public static final Sort NEWEST_FIRST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
    private final TransactionRepository transactions;
    private final WalletService wallets;
    private final Clock clock;

    public TransactionService(TransactionRepository transactions, WalletService wallets, Clock clock) {
        this.transactions = transactions;
        this.wallets = wallets;
        this.clock = clock;
    }

    public PageResponse<TransactionView> history(Long userId, String q, TxType type, Direction direction,
                                                 LocalDate from, LocalDate to, BigDecimal min, BigDecimal max,
                                                 int page, int size) {
        Long walletId = wallets.walletOf(userId).getId();
        Filter f = new Filter(q, type, null, direction, startOf(from), to == null ? null : startOf(to.plusDays(1)), min, max);
        var result = transactions.findAll(TransactionSpecs.forWallet(walletId, f),
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), NEWEST_FIRST));
        return PageResponse.of(result, t -> TransactionView.of(t, walletId));
    }

    public TransactionView one(Long userId, String reference) {
        Long walletId = wallets.walletOf(userId).getId();
        Transaction t = transactions.findByReference(reference)
                .filter(x -> touches(x, walletId))
                .orElseThrow(() -> ApiException.notFound("No transaction with that reference"));
        return TransactionView.of(t, walletId);
    }

    // ---------- statements ----------

    public record Statement(String month, BigDecimal openingBalance, BigDecimal closingBalance, BigDecimal totalIn,
                            BigDecimal totalOut, int count, List<TransactionView> transactions) {}

    public Statement statement(Long userId, YearMonth month) {
        Long walletId = wallets.walletOf(userId).getId();
        Instant start = month.atDay(1).atStartOfDay(clock.getZone()).toInstant();
        Instant end = month.plusMonths(1).atDay(1).atStartOfDay(clock.getZone()).toInstant();
        BigDecimal opening = transactions.latestBefore(walletId, start, PageRequest.of(0, 1)).stream().findFirst()
                .map(t -> TransactionView.of(t, walletId).balanceAfter())
                .orElse(BigDecimal.ZERO.setScale(2));
        List<TransactionView> rows = transactions.forWalletBetween(walletId, start, end).stream()
                .map(t -> TransactionView.of(t, walletId)).toList();
        BigDecimal in = sum(rows, Direction.IN);
        BigDecimal out = sum(rows, Direction.OUT);
        return new Statement(month.toString(), opening, opening.add(in).subtract(out), in, out, rows.size(), rows);
    }

    public String statementCsv(Long userId, YearMonth month) {
        Statement s = statement(userId, month);
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(clock.getZone());
        StringBuilder sb = new StringBuilder();
        sb.append("PayLite statement,").append(s.month()).append('\n');
        sb.append("Opening balance,").append(s.openingBalance()).append('\n');
        sb.append("Date,Reference,Type,Direction,Counterparty,Note,Amount,Balance after\n");
        for (TransactionView t : s.transactions()) {
            sb.append(fmt.format(t.createdAt())).append(',')
              .append(t.reference()).append(',')
              .append(t.type()).append(',')
              .append(t.direction()).append(',')
              .append(csv(t.counterparty() == null ? "" : t.counterparty().fullName())).append(',')
              .append(csv(t.note())).append(',')
              .append(t.signedAmount()).append(',')
              .append(t.balanceAfter()).append('\n');
        }
        sb.append("Total in,").append(s.totalIn()).append('\n');
        sb.append("Total out,").append(s.totalOut()).append('\n');
        sb.append("Closing balance,").append(s.closingBalance()).append('\n');
        return sb.toString();
    }

    /** Quotes a text cell, and stops spreadsheet apps from treating it as a formula. */
    static String csv(String value) {
        if (value == null || value.isEmpty()) return "";
        String v = value;
        if ("=+-@\t\r".indexOf(v.charAt(0)) >= 0) v = "'" + v;
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }

    // ---------- dashboard ----------

    public record MonthTotal(String month, BigDecimal in, BigDecimal out) {}
    public record CategoryTotal(Category category, BigDecimal amount) {}
    public record Dashboard(BigDecimal balance, BigDecimal monthIn, BigDecimal monthOut, List<MonthTotal> months,
                            List<CategoryTotal> categories, List<TransactionView> recent, List<UserLite> recentContacts) {}

    public Dashboard dashboard(Long userId) {
        Wallet w = wallets.walletOf(userId);
        YearMonth now = YearMonth.now(clock);
        YearMonth first = now.minusMonths(5);
        Instant since = first.atDay(1).atStartOfDay(clock.getZone()).toInstant();
        List<TransactionView> rows = transactions.forWalletBetween(w.getId(), since, clock.instant().plusSeconds(86_400)).stream()
                .map(t -> TransactionView.of(t, w.getId())).toList();

        Map<YearMonth, BigDecimal[]> byMonth = new LinkedHashMap<>();
        for (int i = 0; i < 6; i++) byMonth.put(first.plusMonths(i), new BigDecimal[] {BigDecimal.ZERO, BigDecimal.ZERO});
        Map<Category, BigDecimal> byCategory = new EnumMap<>(Category.class);
        for (TransactionView t : rows) {
            YearMonth m = YearMonth.from(t.createdAt().atZone(clock.getZone()));
            BigDecimal[] totals = byMonth.get(m);
            if (totals == null) continue;
            totals[t.direction() == Direction.IN ? 0 : 1] = totals[t.direction() == Direction.IN ? 0 : 1].add(t.amount());
            if (m.equals(now) && t.type() == TxType.TRANSFER && t.direction() == Direction.OUT && t.status() == TxStatus.SUCCESS) {
                byCategory.merge(t.category() == null ? Category.OTHER : t.category(), t.amount(), BigDecimal::add);
            }
        }
        List<MonthTotal> months = byMonth.entrySet().stream()
                .map(e -> new MonthTotal(e.getKey().toString(), scale(e.getValue()[0]), scale(e.getValue()[1]))).toList();
        List<CategoryTotal> categories = byCategory.entrySet().stream()
                .sorted(Map.Entry.<Category, BigDecimal>comparingByValue().reversed())
                .map(e -> new CategoryTotal(e.getKey(), scale(e.getValue()))).toList();

        List<TransactionView> recent = transactions.recentForWallet(w.getId(), PageRequest.of(0, 40)).stream()
                .map(t -> TransactionView.of(t, w.getId())).toList();
        List<UserLite> contacts = recent.stream()
                .filter(t -> t.type() == TxType.TRANSFER && t.direction() == Direction.OUT && t.counterparty() != null)
                .map(TransactionView::counterparty)
                .collect(Collectors.toMap(UserLite::id, u -> u, (a, b) -> a, LinkedHashMap::new))
                .values().stream().limit(5).toList();
        MonthTotal current = months.get(months.size() - 1);
        return new Dashboard(w.getBalance(), current.in(), current.out(), months, categories,
                recent.stream().limit(5).toList(), contacts);
    }

    // ---------- helpers ----------

    private Instant startOf(LocalDate d) {
        return d == null ? null : d.atStartOfDay(clock.getZone()).toInstant();
    }

    private static boolean touches(Transaction t, Long walletId) {
        return (t.getFromWallet() != null && t.getFromWallet().getId().equals(walletId))
                || (t.getToWallet() != null && t.getToWallet().getId().equals(walletId));
    }

    private static BigDecimal sum(List<TransactionView> rows, Direction d) {
        return scale(rows.stream().filter(t -> t.direction() == d).map(TransactionView::amount).reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    private static BigDecimal scale(BigDecimal v) {
        return v.setScale(2, java.math.RoundingMode.HALF_UP);
    }
}
