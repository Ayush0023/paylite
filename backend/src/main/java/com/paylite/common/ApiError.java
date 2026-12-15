package com.paylite.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Map;

/** The one error shape every endpoint returns. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(int status, String error, String code, String message, Map<String, String> fieldErrors) {
}
