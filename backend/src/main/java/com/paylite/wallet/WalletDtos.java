package com.paylite.wallet;

import com.paylite.transaction.Category;
import com.paylite.transaction.PaymentMethod;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public final class WalletDtos {
    private WalletDtos() {}

    public record WalletView(Long id, BigDecimal balance, String currency, WalletStatus status,
                             BigDecimal dailyLimit, BigDecimal spentToday, BigDecimal balanceCap) {}

    public record TopupRequest(
            @NotNull(message = "is required") @DecimalMin(value = "1", message = "must be at least 1")
            @DecimalMax(value = "50000", message = "must be at most 50000")
            @Digits(integer = 7, fraction = 2, message = "can have at most 2 decimal places") BigDecimal amount,
            @NotNull(message = "is required") PaymentMethod method) {}

    public record WithdrawRequest(
            @NotNull(message = "is required") @DecimalMin(value = "1", message = "must be at least 1")
            @DecimalMax(value = "50000", message = "must be at most 50000")
            @Digits(integer = 7, fraction = 2, message = "can have at most 2 decimal places") BigDecimal amount,
            @NotBlank(message = "is required") String pin) {}

    public record TransferRequest(
            @NotBlank(message = "is required") String recipient,
            @NotNull(message = "is required") @DecimalMin(value = "1", message = "must be at least 1")
            @DecimalMax(value = "50000", message = "must be at most 50000")
            @Digits(integer = 7, fraction = 2, message = "can have at most 2 decimal places") BigDecimal amount,
            @Size(max = 140, message = "must be at most 140 characters") String note,
            Category category,
            @NotBlank(message = "is required") String pin) {}
}
