package in.bihartree.common;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;

@Configuration
class SecurityConfig {

	@Bean
	SecurityFilterChain api(HttpSecurity http, CsrfTokenRepository csrfTokens, SecurityContextRepository contexts,
			Problems problems) throws Exception {
		return http
				.authorizeHttpRequests(requests -> requests
						.requestMatchers("/api/auth/**", "/actuator/health", "/error").permitAll()
						.requestMatchers(HttpMethod.GET, "/api/districts", "/api/shared-trees").permitAll()
						// Public trees need no account. TreeAccess decides, and asks everyone else to log in.
						.requestMatchers(HttpMethod.GET, "/api/trees/{id}", "/api/trees/{id}/graph", "/api/people/{id}",
								"/api/people/{id}/photos", "/api/photos/{id}/file").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/removal-requests").permitAll()
						.anyRequest().authenticated())
				.csrf(csrf -> csrf.spa().csrfTokenRepository(csrfTokens))
				.securityContext(context -> context.securityContextRepository(contexts))
				.requestCache(cache -> cache.disable())
				.formLogin(form -> form.disable())
				.httpBasic(basic -> basic.disable())
				.logout(logout -> logout.disable())
				.exceptionHandling(errors -> errors
						.authenticationEntryPoint((request, response, e) -> problems.write(response,
								HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "Please log in to continue."))
						.accessDeniedHandler((request, response, e) -> problems.write(response,
								HttpStatus.FORBIDDEN, "NOT_ALLOWED", "You do not have permission to do that.")))
				.build();
	}

	@Bean
	CsrfTokenRepository csrfTokenRepository() {
		CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
		repository.setCookieCustomizer(cookie -> cookie.secure(true).sameSite("Lax"));
		return repository;
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
	}
}
