package in.bihartree.auth;

import in.bihartree.common.AppProperties;
import in.bihartree.common.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
class AuthController {

	private static final Duration LOGIN_WINDOW = Duration.ofMinutes(15);
	private static final Duration CODE_WINDOW = Duration.ofHours(1);

	record RegisterRequest(
			@NotBlank(message = "Please enter your name.") @Size(max = 120, message = "Please use a shorter name.") String name,
			@NotBlank(message = "Please enter your email.") @Email(message = "That does not look like an email address.") @Size(max = 254, message = "That email is too long.") String email,
			@NotBlank(message = "Please choose a password.") @Size(min = 10, max = 128, message = "Use between 10 and 128 characters.") String password) {
	}

	record LoginRequest(@NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 128) String password) {
	}

	record EmailRequest(@NotBlank @Email @Size(max = 254) String email) {
	}

	record VerifyRequest(@NotBlank @Size(max = 254) String email,
			@NotBlank @Pattern(regexp = "\\d{6}", message = "Enter the 6 digits from the email.") String code,
			@NotBlank @Size(max = 128) String password) {
	}

	record ResetRequest(@NotBlank @Size(max = 254) String email,
			@NotBlank @Pattern(regexp = "\\d{6}", message = "Enter the 6 digits from the email.") String code,
			@NotBlank @Size(min = 10, max = 128, message = "Use between 10 and 128 characters.") String newPassword) {
	}

	record UserResponse(long id, String name, String email, Role role) {
		static UserResponse of(AppUser user) {
			return new UserResponse(user.getId(), user.getName(), user.getEmail(), user.getRole());
		}
	}

	record MeResponse(UserResponse user) {
	}

	private final AuthService auth;
	private final RateLimiter limiter;
	private final AppProperties.RateLimit limits;
	private final SecurityContextRepository contexts;
	private final CsrfTokenRepository csrfTokens;

	AuthController(AuthService auth, RateLimiter limiter, AppProperties properties,
			SecurityContextRepository contexts, CsrfTokenRepository csrfTokens) {
		this.auth = auth;
		this.limiter = limiter;
		this.limits = properties.rateLimit();
		this.contexts = contexts;
		this.csrfTokens = csrfTokens;
	}

	/** Reading the token makes Spring Security send the cookie. */
	@GetMapping("/csrf")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void csrf(CsrfToken token) {
		token.getToken();
	}

	@GetMapping("/me")
	MeResponse me(@AuthenticationPrincipal CurrentUser current) {
		return new MeResponse(current == null ? null : auth.find(current.id()).map(UserResponse::of).orElse(null));
	}

	@PostMapping("/register")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request) {
		String email = AuthService.normalise(body.email());
		limiter.check("register", request.getRemoteAddr(), limits.registerPerAddress(), CODE_WINDOW);
		limitCodes(email, request);
		auth.register(body.name(), email, body.password());
	}

	@PostMapping("/verify-email")
	UserResponse verifyEmail(@Valid @RequestBody VerifyRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		String email = AuthService.normalise(body.email());
		limitPasswordChecks(email, request);
		return startSession(auth.verifyEmail(email, body.code(), body.password()), request, response);
	}

	@PostMapping("/resend-code")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void resendCode(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
		String email = AuthService.normalise(body.email());
		limitCodes(email, request);
		auth.resendCode(email);
	}

	@PostMapping("/login")
	UserResponse login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
		String email = AuthService.normalise(body.email());
		limitPasswordChecks(email, request);
		return startSession(auth.login(email, body.password()), request, response);
	}

	@PostMapping("/logout")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void logout(HttpServletRequest request, HttpServletResponse response) {
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
		SecurityContextHolder.clearContext();
		csrfTokens.saveToken(null, request, response);
	}

	@PostMapping("/forgot-password")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void forgotPassword(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
		String email = AuthService.normalise(body.email());
		limitCodes(email, request);
		auth.forgotPassword(email);
	}

	@PostMapping("/reset-password")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void resetPassword(@Valid @RequestBody ResetRequest body, HttpServletRequest request) {
		limiter.check("code-check", request.getRemoteAddr(), limits.codeCheckPerAddress(), CODE_WINDOW);
		auth.resetPassword(AuthService.normalise(body.email()), body.code(), body.newPassword());
	}

	/** Counted per account and address together, so a stranger cannot lock someone out of their account. */
	private void limitPasswordChecks(String email, HttpServletRequest request) {
		limiter.check("login", request.getRemoteAddr(), limits.loginPerAddress(), LOGIN_WINDOW);
		limiter.check("login", email + '|' + request.getRemoteAddr(), limits.loginPerAccount(), LOGIN_WINDOW);
	}

	private void limitCodes(String email, HttpServletRequest request) {
		limiter.check("code", request.getRemoteAddr(), limits.codePerAddress(), CODE_WINDOW);
		limiter.check("code", email, limits.codePerAccount(), CODE_WINDOW);
	}

	private UserResponse startSession(AppUser user, HttpServletRequest request, HttpServletResponse response) {
		request.getSession(true);
		request.changeSessionId(); // a session ID known before login must not work after it
		var authority = new SimpleGrantedAuthority("ROLE_" + user.getRole().name());
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
				new CurrentUser(user.getId()), null, List.of(authority)));
		SecurityContextHolder.setContext(context);
		contexts.saveContext(context, request, response);
		csrfTokens.saveToken(csrfTokens.generateToken(request), request, response);
		return UserResponse.of(user);
	}
}
