package in.bihartree.common;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("app")
public record AppProperties(
		@NotBlank String mailFrom,
		@NotBlank @Size(min = 32, message = "must be a random value of at least 32 characters") String codeSecret,
		/* Not a Path: Spring would read "../data" as a web resource and refuse it. */
		@NotBlank String photoDir,
		/* Whoever confirms this address becomes the first admin. Empty means nobody does. */
		String adminEmail,
		/* On when a development computer sends real emails: tests and samples use addresses that cannot exist. */
		boolean skipMadeUpAddresses,
		@NotNull @Valid RateLimit rateLimit) {

	public record RateLimit(
			@Positive int loginPerAccount,
			@Positive int loginPerAddress,
			@Positive int registerPerAddress,
			@Positive int codePerAccount,
			@Positive int codePerAddress,
			@Positive int codeCheckPerAddress,
			@Positive int removalPerAddress) {
	}
}
