package in.bihartree.common;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.nio.file.Path;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("app")
public record AppProperties(
		@NotBlank String mailFrom,
		@NotBlank @Size(min = 32, message = "must be a random value of at least 32 characters") String codeSecret,
		@NotNull Path photoDir,
		@NotNull @Valid RateLimit rateLimit) {

	public record RateLimit(
			@Positive int loginPerAccount,
			@Positive int loginPerAddress,
			@Positive int registerPerAddress,
			@Positive int codePerAccount,
			@Positive int codePerAddress,
			@Positive int codeCheckPerAddress) {
	}
}
