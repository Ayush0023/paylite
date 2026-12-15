package com.paylite.request;

import com.paylite.common.ApiException;
import com.paylite.request.RequestDtos.*;
import com.paylite.transaction.Category;
import com.paylite.transaction.Transaction;
import com.paylite.user.PinService;
import com.paylite.user.User;
import com.paylite.user.UserRepository;
import com.paylite.user.UserResolver;
import com.paylite.wallet.WalletService;
import java.time.Clock;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class MoneyRequestService {
    private final MoneyRequestRepository requests;
    private final UserRepository users;
    private final UserResolver resolver;
    private final PinService pins;
    private final WalletService wallets;
    private final Clock clock;
    private final TransactionTemplate tx;

    public MoneyRequestService(MoneyRequestRepository requests, UserRepository users, UserResolver resolver, PinService pins,
                               WalletService wallets, Clock clock, PlatformTransactionManager txManager) {
        this.requests = requests;
        this.users = users;
        this.resolver = resolver;
        this.pins = pins;
        this.wallets = wallets;
        this.clock = clock;
        this.tx = new TransactionTemplate(txManager);
    }

    @Transactional
    public RequestView create(Long userId, CreateRequest req) {
        User payer = resolver.require(req.payer());
        if (payer.getId().equals(userId)) throw ApiException.badRequest("SELF_TRANSFER", "You can't request money from yourself");
        MoneyRequest r = new MoneyRequest();
        r.setRequester(users.getReferenceById(userId));
        r.setPayer(payer);
        r.setAmount(WalletService.money(req.amount()));
        r.setNote(req.note() == null || req.note().isBlank() ? null : req.note().trim());
        r.setCreatedAt(clock.instant());
        r.setUpdatedAt(r.getCreatedAt());
        return RequestView.of(requests.save(r));
    }

    @Transactional(readOnly = true)
    public List<RequestView> list(Long userId, String box) {
        List<MoneyRequest> rows = "outgoing".equalsIgnoreCase(box)
                ? requests.findByRequesterIdOrderByCreatedAtDescIdDesc(userId)
                : requests.findByPayerIdOrderByCreatedAtDescIdDesc(userId);
        return rows.stream().map(RequestView::of).toList();
    }

    public RequestView pay(Long userId, Long id, PayRequest req) {
        MoneyRequest found = requests.findById(id).orElseThrow(() -> ApiException.notFound("Request not found"));
        if (!found.getPayer().getId().equals(userId)) throw ApiException.forbidden("Only the person asked can pay this request");
        requirePending(found);
        pins.verify(userId, req.pin());
        return tx.execute(s -> {
            MoneyRequest r = requests.lockById(id).orElseThrow();
            requirePending(r);
            Transaction t = wallets.move(userId, r.getRequester().getId(), r.getAmount(),
                    r.getNote() == null ? "Paid request" : r.getNote(), Category.OTHER, null);
            r.setTransaction(t);
            r.setStatus(RequestStatus.PAID);
            r.setUpdatedAt(clock.instant());
            return RequestView.of(r);
        });
    }

    @Transactional
    public RequestView decline(Long userId, Long id) {
        MoneyRequest r = requests.lockById(id).orElseThrow(() -> ApiException.notFound("Request not found"));
        if (!r.getPayer().getId().equals(userId)) throw ApiException.forbidden("Only the person asked can decline this request");
        requirePending(r);
        r.setStatus(RequestStatus.DECLINED);
        r.setUpdatedAt(clock.instant());
        return RequestView.of(r);
    }

    @Transactional
    public RequestView cancel(Long userId, Long id) {
        MoneyRequest r = requests.lockById(id).orElseThrow(() -> ApiException.notFound("Request not found"));
        if (!r.getRequester().getId().equals(userId)) throw ApiException.forbidden("Only the person who asked can cancel this request");
        requirePending(r);
        r.setStatus(RequestStatus.CANCELLED);
        r.setUpdatedAt(clock.instant());
        return RequestView.of(r);
    }

    private static void requirePending(MoneyRequest r) {
        if (r.getStatus() != RequestStatus.PENDING) {
            throw ApiException.invalidState("This request is already " + r.getStatus().name().toLowerCase());
        }
    }
}
