package com.paylite.request;

import com.paylite.request.RequestDtos.*;
import com.paylite.security.AuthUser;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/requests")
public class MoneyRequestController {
    private final MoneyRequestService service;

    public MoneyRequestController(MoneyRequestService service) { this.service = service; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RequestView create(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody CreateRequest req) {
        return service.create(me.id(), req);
    }

    @GetMapping
    public List<RequestView> list(@AuthenticationPrincipal AuthUser me, @RequestParam(defaultValue = "incoming") String box) {
        return service.list(me.id(), box);
    }

    @PostMapping("/{id}/pay")
    public RequestView pay(@AuthenticationPrincipal AuthUser me, @PathVariable Long id, @Valid @RequestBody PayRequest req) {
        return service.pay(me.id(), id, req);
    }

    @PostMapping("/{id}/decline")
    public RequestView decline(@AuthenticationPrincipal AuthUser me, @PathVariable Long id) {
        return service.decline(me.id(), id);
    }

    @PostMapping("/{id}/cancel")
    public RequestView cancel(@AuthenticationPrincipal AuthUser me, @PathVariable Long id) {
        return service.cancel(me.id(), id);
    }
}
