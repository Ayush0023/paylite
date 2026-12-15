package com.paylite.user;

import com.paylite.common.ApiException;
import com.paylite.security.JwtService;
import com.paylite.user.UserDtos.*;
import com.paylite.wallet.Wallet;
import com.paylite.wallet.WalletRepository;
import com.paylite.wallet.WalletService;
import java.time.Clock;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {
    private final UserRepository users;
    private final WalletRepository wallets;
    private final WalletService walletService;
    private final UserResolver resolver;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final Clock clock;

    public UserService(UserRepository users, WalletRepository wallets, WalletService walletService, UserResolver resolver,
                       PasswordEncoder encoder, JwtService jwt, Clock clock) {
        this.users = users;
        this.wallets = wallets;
        this.walletService = walletService;
        this.resolver = resolver;
        this.encoder = encoder;
        this.jwt = jwt;
        this.clock = clock;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String email = req.email().trim().toLowerCase();
        if (users.existsByEmailIgnoreCase(email)) throw ApiException.conflict("EMAIL_TAKEN", "This email is already registered");
        if (users.existsByPhone(req.phone())) throw ApiException.conflict("PHONE_TAKEN", "This phone number is already registered");
        User u = createUser(req.fullName().trim(), email, req.phone(), req.password(), req.pin(), Role.USER);
        return authResponse(u);
    }

    /** Also used by the demo data loader. */
    @Transactional
    public User createUser(String fullName, String email, String phone, String password, String pin, Role role) {
        User u = new User();
        u.setFullName(fullName);
        u.setEmail(email.toLowerCase());
        u.setPhone(phone);
        u.setHandle(uniqueHandle(email));
        u.setPasswordHash(encoder.encode(password));
        u.setPinHash(encoder.encode(pin));
        u.setRole(role);
        u.setCreatedAt(clock.instant());
        users.save(u);
        Wallet w = new Wallet();
        w.setUser(u);
        w.setCreatedAt(u.getCreatedAt());
        wallets.save(w);
        return u;
    }

    private String uniqueHandle(String email) {
        String base = email.substring(0, email.indexOf('@')).toLowerCase().replaceAll("[^a-z0-9]", "");
        if (base.length() < 3) base = (base + "user").substring(0, 4);
        if (base.length() > 30) base = base.substring(0, 30);
        String handle = base + "@paylite";
        for (int i = 2; users.existsByHandleIgnoreCase(handle); i++) handle = base + i + "@paylite";
        return handle;
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        User u = resolver.find(req.identifier())
                .filter(x -> encoder.matches(req.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "Wrong email, phone or password"));
        return authResponse(u);
    }

    private AuthResponse authResponse(User u) {
        JwtService.Token t = jwt.issue(u.getId(), u.getRole().name());
        return new AuthResponse(t.value(), t.expiresAt(), view(u));
    }

    @Transactional(readOnly = true)
    public UserView me(Long userId) {
        return view(get(userId));
    }

    @Transactional
    public UserView updateProfile(Long userId, UpdateProfileRequest req) {
        User u = get(userId);
        u.setFullName(req.fullName().trim());
        return view(u);
    }

    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest req) {
        User u = get(userId);
        checkPassword(u, req.currentPassword());
        u.setPasswordHash(encoder.encode(req.newPassword()));
    }

    @Transactional
    public void changePin(Long userId, ChangePinRequest req) {
        User u = get(userId);
        checkPassword(u, req.password());
        u.setPinHash(encoder.encode(req.newPin()));
        u.setPinFailedAttempts(0);
        u.setPinLockedUntil(null);
    }

    private void checkPassword(User u, String password) {
        if (!encoder.matches(password, u.getPasswordHash())) {
            throw ApiException.badRequest("BAD_CREDENTIALS", "Your current password is wrong");
        }
    }

    public User get(Long userId) {
        return users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
    }

    private UserView view(User u) {
        return new UserView(u.getId(), u.getFullName(), u.getEmail(), u.getPhone(), u.getHandle(), u.getRole(),
                u.getCreatedAt(), walletService.view(u.getId()));
    }
}
