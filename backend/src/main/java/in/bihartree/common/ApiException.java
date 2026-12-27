package in.bihartree.common;

import java.util.Map;
import org.springframework.http.HttpStatus;

/** A failure the user can understand. The code is stable; the frontend translates it. */
public class ApiException extends RuntimeException {

	private final HttpStatus status;
	private final String code;
	private final transient Map<String, Object> details;

	public ApiException(HttpStatus status, String code, String message) {
		this(status, code, message, Map.of());
	}

	/** Details are added to the response next to the code. */
	public ApiException(HttpStatus status, String code, String message, Map<String, Object> details) {
		super(message);
		this.status = status;
		this.code = code;
		this.details = details;
	}

	/** Also used when something exists but belongs to someone else, so the two look the same. */
	public static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "We could not find that.");
	}

	/** Also used when a signed-out visitor asks for something that does not exist, so the two look the same. */
	public static ApiException loginRequired() {
		return new ApiException(HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "Please log in to continue.");
	}

	public static ApiException notAllowed() {
		return new ApiException(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "You do not have permission to do that.");
	}

	public static ApiException invalidField(String field, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_INPUT", "Please check the highlighted fields.",
				Map.of("fieldErrors", Map.of(field, message)));
	}

	public static ApiException stale() {
		return new ApiException(HttpStatus.CONFLICT, "CHANGED_ELSEWHERE",
				"Someone changed this after you opened it. Reload the page to see the latest details.");
	}

	public HttpStatus status() {
		return status;
	}

	public String code() {
		return code;
	}

	public Map<String, Object> details() {
		return details;
	}
}
