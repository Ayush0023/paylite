package com.paylite.admin;

import com.paylite.common.PageResponse;
import com.paylite.security.AuthUser;
import com.paylite.transaction.TransactionDtos.AdminTransactionView;
import com.paylite.transaction.TxStatus;
import com.paylite.transaction.TxType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Back-office screens. The security config already limits /api/admin to admins; @PreAuthorize is a second check. */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final AdminService admin;

    public AdminController(AdminService admin) { this.admin = admin; }

    public record ReverseRequest(@NotBlank(message = "is required") @Size(max = 200, message = "must be at most 200 characters") String reason) {}

    @GetMapping("/stats")
    public AdminService.Stats stats() {
        return admin.stats();
    }

    @GetMapping("/users")
    public PageResponse<AdminService.AdminUserView> users(@RequestParam(required = false) String q,
                                                          @RequestParam(defaultValue = "0") int page,
                                                          @RequestParam(defaultValue = "20") int size) {
        return admin.users(q, page, size);
    }

    @PostMapping("/users/{id}/freeze")
    public AdminService.AdminUserView freeze(@PathVariable Long id) {
        return admin.setFrozen(id, true);
    }

    @PostMapping("/users/{id}/unfreeze")
    public AdminService.AdminUserView unfreeze(@PathVariable Long id) {
        return admin.setFrozen(id, false);
    }

    @GetMapping("/transactions")
    public PageResponse<AdminTransactionView> transactions(@RequestParam(required = false) String q,
                                                           @RequestParam(required = false) TxType type,
                                                           @RequestParam(required = false) TxStatus status,
                                                           @RequestParam(defaultValue = "0") int page,
                                                           @RequestParam(defaultValue = "20") int size) {
        return admin.transactions(q, type, status, page, size);
    }

    @PostMapping("/transactions/{reference}/reverse")
    public AdminTransactionView reverse(@AuthenticationPrincipal AuthUser me, @PathVariable String reference,
                                        @Valid @RequestBody ReverseRequest req) {
        return admin.reverse(me.id(), reference, req.reason());
    }
}
