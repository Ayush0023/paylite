package com.paylite.demo;

import com.paylite.contact.Contact;
import com.paylite.contact.ContactRepository;
import com.paylite.request.MoneyRequest;
import com.paylite.request.MoneyRequestRepository;
import com.paylite.request.RequestStatus;
import com.paylite.transaction.*;
import com.paylite.user.Role;
import com.paylite.user.User;
import com.paylite.user.UserRepository;
import com.paylite.user.UserService;
import com.paylite.wallet.Wallet;
import com.paylite.wallet.WalletRepository;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Fills an empty database with about three months of believable activity, so every screen has something to show.
 * Runs only with the "demo" profile and only when there are no users yet.
 * Logins: ayush@paylite.dev / Demo@1234 (PIN 1234), admin@paylite.dev / Admin@1234.
 */
@Component
@Profile("demo")
public class DemoDataLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DemoDataLoader.class);
    public static final String PASSWORD = "Demo@1234";
    public static final String ADMIN_PASSWORD = "Admin@1234";
    public static final String PIN = "1234";

    private final UserRepository users;
    private final UserService userService;
    private final WalletRepository wallets;
    private final TransactionRepository transactions;
    private final MoneyRequestRepository requests;
    private final ContactRepository contacts;
    private final ReferenceGenerator refs;
    private final Clock clock;

    private final Random rnd = new Random(20261215);
    private final Map<String, User> u = new HashMap<>();
    private final Map<String, Wallet> w = new HashMap<>();

    public DemoDataLoader(UserRepository users, UserService userService, WalletRepository wallets,
                          TransactionRepository transactions, MoneyRequestRepository requests, ContactRepository contacts,
                          ReferenceGenerator refs, Clock clock) {
        this.users = users;
        this.userService = userService;
        this.wallets = wallets;
        this.transactions = transactions;
        this.requests = requests;
        this.contacts = contacts;
        this.refs = refs;
        this.clock = clock;
    }

    private record Person(String key, String name, String email, String phone, int openingTopup, Role role) {}

    private static final List<Person> PEOPLE = List.of(
            new Person("ayush", "Ayush Singh", "ayush@paylite.dev", "9876543210", 0, Role.USER),
            new Person("neha", "Neha Kapoor", "neha@paylite.dev", "9812345678", 30000, Role.USER),
            new Person("rahul", "Rahul Verma", "rahul@paylite.dev", "9898012345", 25000, Role.USER),
            new Person("priya", "Priya Sharma", "priya@paylite.dev", "9765432109", 28000, Role.USER),
            new Person("mehta", "Raj Mehta", "rajmehta@paylite.dev", "9810011223", 5000, Role.USER),
            new Person("spice", "Spice Route Kitchen", "spiceroute@paylite.dev", "9871100220", 0, Role.USER),
            new Person("urja", "Urja Power & Gas", "urjapower@paylite.dev", "9871100330", 0, Role.USER),
            new Person("mart", "Nukkad Mart", "nukkadmart@paylite.dev", "9871100440", 0, Role.USER),
            new Person("safar", "Safar Cabs", "safarcabs@paylite.dev", "9871100550", 0, Role.USER),
            new Person("admin", "PayLite Admin", "admin@paylite.dev", "9000000001", 0, Role.ADMIN));

    /** One planned money movement. */
    private record Event(LocalDateTime when, TxType type, String from, String to, int amount, String note,
                         Category category, PaymentMethod method, String tag) {}

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.count() > 0) {
            log.info("Demo data: database already has users, nothing loaded");
            return;
        }
        ZoneId zone = clock.getZone();
        LocalDate today = LocalDate.now(clock);
        LocalDate start = today.minusDays(92);
        int days = 92;

        for (int i = 0; i < PEOPLE.size(); i++) {
            Person p = PEOPLE.get(i);
            User user = userService.createUser(p.name(), p.email(), p.phone(),
                    p.role() == Role.ADMIN ? ADMIN_PASSWORD : PASSWORD, PIN, p.role());
            user.setCreatedAt(start.minusDays(10 - i).atTime(9, 0).atZone(zone).toInstant());
            u.put(p.key(), user);
            w.put(p.key(), wallets.findByUserId(user.getId()).orElseThrow());
        }

        List<Event> events = new ArrayList<>();
        for (Person p : PEOPLE) {
            if (p.openingTopup() > 0) events.add(new Event(at(start, 0, 9), TxType.TOPUP, null, p.key(), p.openingTopup(), null, null, PaymentMethod.NETBANKING, null));
        }
        events.add(new Event(at(start, 0, 10), TxType.TOPUP, null, "ayush", 25000, null, null, PaymentMethod.UPI, null));
        for (int d = 10; d < days; d += 9 + rnd.nextInt(4)) {
            events.add(new Event(at(start, d, 8 + rnd.nextInt(3)), TxType.TOPUP, null, "ayush", between(4000, 15000, 500), null, null,
                    pick(PaymentMethod.UPI, PaymentMethod.UPI, PaymentMethod.CARD, PaymentMethod.NETBANKING), null));
        }
        // Monthly rent and bills.
        for (int m = 0; m < 4; m++) {
            LocalDate monthStart = start.withDayOfMonth(1).plusMonths(m);
            int base = (int) (monthStart.toEpochDay() - start.toEpochDay());
            String monthName = monthStart.getMonth().getDisplayName(java.time.format.TextStyle.FULL, Locale.ENGLISH);
            transfer(events, start, days, base + 2, 10, "ayush", "mehta", 14000, Category.RENT, "Rent for " + monthName);
            transfer(events, start, days, base + 7, 19, "ayush", "urja", between(1100, 2200, 10), Category.BILLS, "Electricity bill");
            transfer(events, start, days, base + 12, 20, "ayush", "urja", between(780, 1050, 5), Category.BILLS, "Piped gas bill");
            transfer(events, start, days, base + 15, 21, "ayush", "urja", pickInt(299, 719, 999), Category.BILLS, pick("Mobile recharge", "Broadband bill"));
        }
        for (int d = 1; d < days; d += 4 + rnd.nextInt(3)) {
            transfer(events, start, days, d, pickInt(13, 14, 20, 21), "ayush", "spice", between(160, 640, 10), Category.FOOD,
                    pick("Lunch thali", "Dinner order", "Paneer roll combo", "Biryani for two", "Weekend brunch", "Chai and samosa"));
        }
        for (int d = 6; d < days; d += 11 + rnd.nextInt(6)) {
            transfer(events, start, days, d, 18, "ayush", "mart", between(450, 2800, 10), Category.SHOPPING,
                    pick("Groceries", "Monthly groceries", "Household items", "Kurta for Diwali"));
        }
        for (int d = 4; d < days; d += 14 + rnd.nextInt(6)) {
            transfer(events, start, days, d, 9, "ayush", "safar", between(220, 900, 10), Category.TRAVEL,
                    pick("Cab to office", "Airport drop", "Cab home"));
        }
        String[] friends = {"neha", "rahul", "priya"};
        for (int d = 3; d < days; d += 4 + rnd.nextInt(4)) {
            String f = pick(friends);
            Category c = pick(Category.FOOD, Category.FOOD, Category.ENTERTAINMENT, Category.TRAVEL, Category.OTHER);
            String note = switch (c) {
                case FOOD -> pick("Dinner split", "Pizza night share", "Momos treat", "Cafe bill share");
                case ENTERTAINMENT -> pick("Movie tickets", "Cricket match tickets", "Bowling night");
                case TRAVEL -> pick("Goa trip share", "Train tickets", "Cab share");
                default -> pick("Birthday gift pool", "Returning the loan", "Thanks for covering me");
            };
            boolean incoming = rnd.nextDouble() < 0.45;
            transfer(events, start, days, d, pickInt(12, 17, 22), incoming ? f : "ayush", incoming ? "ayush" : f, between(200, 2400, 10), c, note);
        }
        String[][] pairs = {{"neha", "priya"}, {"priya", "rahul"}, {"rahul", "neha"}, {"neha", "spice"}, {"priya", "mart"}};
        for (int d = 1; d < days; d += 1 + rnd.nextInt(2)) {
            String[] p = pick(pairs);
            transfer(events, start, days, d, 16, p[0], p[1], between(150, 1800, 10),
                    pick(Category.FOOD, Category.SHOPPING, Category.OTHER), pick("Split", "Snacks", "Shared cab", "Gift"));
        }
        events.add(new Event(at(start, 32, 11), TxType.WITHDRAWAL, "ayush", null, 5000, null, null, PaymentMethod.BANK, null));
        events.add(new Event(at(start, 69, 11), TxType.WITHDRAWAL, "ayush", null, 3000, null, null, PaymentMethod.BANK, null));
        int dup = 51;
        events.add(new Event(start.plusDays(dup).atTime(20, 5), TxType.TRANSFER, "ayush", "spice", 540, "Party order #4471", Category.FOOD, PaymentMethod.WALLET, null));
        events.add(new Event(start.plusDays(dup).atTime(20, 7), TxType.TRANSFER, "ayush", "spice", 540, "Party order #4471 (charged twice)", Category.FOOD, PaymentMethod.WALLET, "dup"));
        events.add(new Event(start.plusDays(dup + 1).atTime(11, 40), TxType.REVERSAL, null, null, 0, "Duplicate payment for the same order", null, PaymentMethod.WALLET, "dup"));
        events.add(new Event(start.plusDays(28).atTime(15, 10), TxType.TRANSFER, "ayush", "neha", 650, "Concert tickets", Category.OTHER, PaymentMethod.WALLET, "req:neha"));
        events.add(new Event(start.plusDays(55).atTime(18, 20), TxType.TRANSFER, "rahul", "ayush", 1200, "Your share of the Goa hotel", Category.OTHER, PaymentMethod.WALLET, "req:ayush"));
        LocalDateTime now = LocalDateTime.now(clock);
        if (now.getHour() >= 1) {
            events.add(new Event(today.atTime(Math.min(now.getHour() - 1, 9), 5), TxType.TRANSFER, "ayush", "spice", 240,
                    "Morning chai and poha", Category.FOOD, PaymentMethod.WALLET, null));
        }
        events.sort(Comparator.comparing(Event::when));

        Map<String, Transaction> tagged = new HashMap<>();
        int posted = 0;
        for (Event e : events) {
            Instant when = e.when().atZone(zone).toInstant();
            if (when.isAfter(clock.instant())) continue;
            Transaction t = e.type() == TxType.REVERSAL ? reverse(tagged.get(e.tag()), e.note(), when) : post(e, when);
            if (t == null) continue;
            posted++;
            if (e.tag() != null) tagged.put(e.tag(), t);
            if (e.tag() != null && e.tag().startsWith("req:")) paidRequest(t, when);
        }

        Instant created = start.atTime(12, 0).atZone(zone).toInstant();
        pending("priya", "ayush", 380, "Snacks for the study group", today.minusDays(1));
        pending("ayush", "rahul", 900, "Cricket match tickets", today.minusDays(2));
        closed("rahul", "ayush", 1500, "Bike service share", RequestStatus.DECLINED, today.minusDays(20));
        closed("ayush", "priya", 300, "Chai and maggi", RequestStatus.CANCELLED, today.minusDays(35));
        contact("neha", "Neha", created);
        contact("rahul", "Rahul (college)", created);
        contact("priya", "Priya", created);
        contact("mehta", "Landlord", created);
        log.info("Demo data loaded: {} users, {} transactions. Log in as ayush@paylite.dev / {}", PEOPLE.size(), posted, PASSWORD);
    }

    private Transaction post(Event e, Instant when) {
        Wallet from = e.from() == null ? null : w.get(e.from());
        Wallet to = e.to() == null ? null : w.get(e.to());
        BigDecimal amount = BigDecimal.valueOf(e.amount()).setScale(2);
        if (from != null && from.getBalance().compareTo(amount) < 0) return null;
        if (to != null && to.getBalance().add(amount).compareTo(BigDecimal.valueOf(200000)) > 0) return null;
        Transaction t = base(e.type(), amount, e.method(), e.from() != null ? u.get(e.from()) : u.get(e.to()), when);
        if (from != null) {
            from.setBalance(from.getBalance().subtract(amount));
            t.setFromWallet(from);
            t.setFromBalanceAfter(from.getBalance());
        }
        if (to != null) {
            to.setBalance(to.getBalance().add(amount));
            t.setToWallet(to);
            t.setToBalanceAfter(to.getBalance());
        }
        t.setCategory(e.category());
        t.setNote(switch (e.type()) {
            case TOPUP -> "Added via " + (e.method() == PaymentMethod.NETBANKING ? "net banking" : e.method() == PaymentMethod.CARD ? "card" : "UPI") + " (simulated)";
            case WITHDRAWAL -> "Withdrawn to linked bank account (simulated)";
            default -> e.note();
        });
        return transactions.save(t);
    }

    private Transaction reverse(Transaction original, String reason, Instant when) {
        if (original == null) return null;
        Wallet receiver = original.getToWallet();
        Wallet sender = original.getFromWallet();
        receiver.setBalance(receiver.getBalance().subtract(original.getAmount()));
        sender.setBalance(sender.getBalance().add(original.getAmount()));
        original.setStatus(TxStatus.REVERSED);
        Transaction r = base(TxType.REVERSAL, original.getAmount(), PaymentMethod.WALLET, u.get("admin"), when);
        r.setFromWallet(receiver);
        r.setToWallet(sender);
        r.setFromBalanceAfter(receiver.getBalance());
        r.setToBalanceAfter(sender.getBalance());
        r.setReversalOf(original);
        r.setReversalReason(reason);
        r.setNote("Reversal of " + original.getReference() + ": " + reason);
        return transactions.save(r);
    }

    private Transaction base(TxType type, BigDecimal amount, PaymentMethod method, User initiator, Instant when) {
        Transaction t = new Transaction();
        t.setReference(refs.next(LocalDate.ofInstant(when, clock.getZone())));
        t.setType(type);
        t.setAmount(amount);
        t.setMethod(method);
        t.setInitiatedBy(initiator);
        t.setCreatedAt(when);
        return t;
    }

    private void paidRequest(Transaction t, Instant when) {
        MoneyRequest r = new MoneyRequest();
        r.setRequester(t.getToWallet().getUser());
        r.setPayer(t.getFromWallet().getUser());
        r.setAmount(t.getAmount());
        r.setNote(t.getNote());
        r.setStatus(RequestStatus.PAID);
        r.setTransaction(t);
        r.setCreatedAt(when.minus(Duration.ofHours(3)));
        r.setUpdatedAt(when);
        requests.save(r);
    }

    private void pending(String requester, String payer, int amount, String note, LocalDate day) {
        closed(requester, payer, amount, note, RequestStatus.PENDING, day);
    }

    private void closed(String requester, String payer, int amount, String note, RequestStatus status, LocalDate day) {
        MoneyRequest r = new MoneyRequest();
        r.setRequester(u.get(requester));
        r.setPayer(u.get(payer));
        r.setAmount(BigDecimal.valueOf(amount).setScale(2));
        r.setNote(note);
        r.setStatus(status);
        Instant when = day.atTime(17, 30).atZone(clock.getZone()).toInstant();
        if (when.isAfter(clock.instant())) when = clock.instant();
        r.setCreatedAt(when);
        r.setUpdatedAt(when);
        requests.save(r);
    }

    private void contact(String who, String nickname, Instant created) {
        Contact c = new Contact();
        c.setOwner(u.get("ayush"));
        c.setContact(u.get(who));
        c.setNickname(nickname);
        c.setCreatedAt(created);
        contacts.save(c);
    }

    private void transfer(List<Event> events, LocalDate start, int days, int day, int hour, String from, String to,
                          int amount, Category category, String note) {
        if (day <= 0 || day >= days) return;
        events.add(new Event(at(start, day, hour), TxType.TRANSFER, from, to, amount, note, category, PaymentMethod.WALLET, null));
    }

    private LocalDateTime at(LocalDate start, int day, int hour) {
        return start.plusDays(day).atTime(hour, rnd.nextInt(60), rnd.nextInt(60));
    }

    private int between(int lo, int hi, int step) {
        return (int) Math.round((lo + rnd.nextDouble() * (hi - lo)) / step) * step;
    }

    @SafeVarargs
    private <T> T pick(T... options) {
        return options[rnd.nextInt(options.length)];
    }

    private int pickInt(int... options) {
        return options[rnd.nextInt(options.length)];
    }
}
