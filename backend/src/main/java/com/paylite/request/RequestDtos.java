package com.paylite.request;

import com.paylite.user.UserDtos.UserLite;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;

public final class RequestDtos {
    private RequestDtos() {}

    public record CreateRequest(
            @NotBlank(message = "is required") String payer,
            @NotNull(message = "is required") @DecimalMin(value = "1", message = "must be at least 1")
            @DecimalMax(value = "50000", message = "must be at most 50000")
            @Digits(integer = 7, fraction = 2, message = "can have at most 2 decimal places") BigDecimal amount,
            @Size(max = 140, message = "must be at most 140 characters") String note) {}

    public record PayRequest(@NotBlank(message = "is required") String pin) {}

    public record RequestView(Long id, BigDecimal amount, String note, RequestStatus status, UserLite requester,
                              UserLite payer, Instant createdAt, String transactionReference) {
        public static RequestView of(MoneyRequest r) {
            return new RequestView(r.getId(), r.getAmount(), r.getNote(), r.getStatus(), UserLite.of(r.getRequester()),
                    UserLite.of(r.getPayer()), r.getCreatedAt(),
                    r.getTransaction() == null ? null : r.getTransaction().getReference());
        }
    }
}
