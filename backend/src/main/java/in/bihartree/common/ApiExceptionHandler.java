package in.bihartree.common;

import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler
	ResponseEntity<ProblemDetail> handle(ApiException e) {
		ProblemDetail problem = Problems.of(e.status(), e.code(), e.getMessage());
		e.details().forEach(problem::setProperty);
		return ResponseEntity.status(e.status()).body(problem);
	}

	@ExceptionHandler
	ResponseEntity<ProblemDetail> handle(OptimisticLockingFailureException e) {
		return handle(ApiException.stale());
	}

	@ExceptionHandler
	ResponseEntity<ProblemDetail> handle(Exception e) throws Exception {
		if (e instanceof AccessDeniedException || e instanceof AuthenticationException) {
			throw e; // Spring Security answers these
		}
		log.error("Unexpected error", e);
		return ResponseEntity.internalServerError().body(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR,
				"UNEXPECTED", "Something went wrong on our side. Please try again."));
	}

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException e,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		Map<String, String> fields = new LinkedHashMap<>();
		e.getBindingResult().getFieldErrors().forEach(f -> fields.putIfAbsent(f.getField(), f.getDefaultMessage()));
		ProblemDetail problem = Problems.of(HttpStatus.BAD_REQUEST, "INVALID_INPUT", "Please check the highlighted fields.");
		problem.setProperty("fieldErrors", fields);
		return ResponseEntity.badRequest().body(problem);
	}

	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception e, Object body, HttpHeaders headers,
			HttpStatusCode status, WebRequest request) {
		HttpStatus known = HttpStatus.valueOf(status.value());
		ProblemDetail problem = known == HttpStatus.NOT_FOUND
				? Problems.of(known, "NOT_FOUND", "We could not find that.")
				: known == HttpStatus.CONTENT_TOO_LARGE
				? Problems.of(known, "PHOTO_TOO_LARGE", "Photos can be up to 5 MB.")
				: Problems.of(known, "BAD_REQUEST", "We could not understand that request.");
		return ResponseEntity.status(status).headers(headers).body(problem);
	}
}
