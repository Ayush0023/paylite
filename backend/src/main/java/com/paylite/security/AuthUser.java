package com.paylite.security;

/** The signed-in person, taken from the JWT. Controllers get it with @AuthenticationPrincipal. */
public record AuthUser(Long id, String role) {
    public boolean isAdmin() { return "ADMIN".equals(role); }
}
