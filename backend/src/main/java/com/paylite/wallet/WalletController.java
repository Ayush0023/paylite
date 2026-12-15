package com.paylite.wallet;

import com.paylite.security.AuthUser;
import com.paylite.transaction.TransactionDtos.TransactionView;
import com.paylite.wallet.WalletDtos.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class WalletController {
    private final WalletService wallets;

    public WalletController(WalletService wallets) { this.wallets = wallets; }

    @GetMapping("/wallet")
    public WalletView wallet(@AuthenticationPrincipal AuthUser me) {
        return wallets.view(me.id());
    }

    @PostMapping("/wallet/topup")
    @ResponseStatus(HttpStatus.CREATED)
    public TransactionView topup(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody TopupRequest req,
                                 @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        return wallets.topup(me.id(), req, key);
    }

    @PostMapping("/wallet/withdraw")
    @ResponseStatus(HttpStatus.CREATED)
    public TransactionView withdraw(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody WithdrawRequest req) {
        return wallets.withdraw(me.id(), req);
    }

    @PostMapping("/transfers")
    @ResponseStatus(HttpStatus.CREATED)
    public TransactionView transfer(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody TransferRequest req,
                                    @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        return wallets.transfer(me.id(), req, key);
    }
}
