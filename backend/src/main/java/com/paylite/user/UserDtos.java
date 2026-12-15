package com.paylite.user;

import com.paylite.wallet.WalletDtos.WalletView;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class UserDtos {
    private UserDtos() {}

    public static final String PASSWORD_RULE = "^(?=.*[A-Za-z])(?=.*\\d).{8,72}$";
    public static final String PASSWORD_MESSAGE = "must be 8+ characters with a letter and a digit";

    public record RegisterRequest(
            @NotBlank(message = "is required") @Size(min = 2, max = 80, message = "must be 2 to 80 characters") String fullName,
            @NotBlank(message = "is required") @Email(message = "must be a valid email") @Size(max = 120) String email,
            @NotBlank(message = "is required") @Pattern(regexp = "^[6-9]\\d{9}$", message = "must be a 10-digit Indian mobile number") String phone,
            @NotBlank(message = "is required") @Pattern(regexp = PASSWORD_RULE, message = PASSWORD_MESSAGE) String password,
            @NotBlank(message = "is required") @Pattern(regexp = "^\\d{4}$", message = "must be 4 digits") String pin) {}

    public record LoginRequest(@NotBlank(message = "is required") String identifier,
                               @NotBlank(message = "is required") String password) {}

    public record UpdateProfileRequest(
            @NotBlank(message = "is required") @Size(min = 2, max = 80, message = "must be 2 to 80 characters") String fullName) {}

    public record ChangePasswordRequest(@NotBlank(message = "is required") String currentPassword,
                                        @NotBlank(message = "is required") @Pattern(regexp = PASSWORD_RULE, message = PASSWORD_MESSAGE) String newPassword) {}

    public record ChangePinRequest(@NotBlank(message = "is required") String password,
                                   @NotBlank(message = "is required") @Pattern(regexp = "^\\d{4}$", message = "must be 4 digits") String newPin) {}

    public record UserLite(Long id, String fullName, String handle, String maskedPhone) {
        public static UserLite of(User u) {
            if (u == null) return null;
            return new UserLite(u.getId(), u.getFullName(), u.getHandle(), "******" + u.getPhone().substring(6));
        }
    }

    public record UserView(Long id, String fullName, String email, String phone, String handle, Role role,
                           Instant createdAt, WalletView wallet) {}

    public record AuthResponse(String token, Instant expiresAt, UserView user) {}
}
