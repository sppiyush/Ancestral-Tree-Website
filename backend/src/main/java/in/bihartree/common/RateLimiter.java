package in.bihartree.common;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.github.bucket4j.Bucket;
import java.time.Duration;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Counts attempts in memory. This is enough for one server; a second would need shared storage. */
@Component
public class RateLimiter {

	private static final Duration LONGEST_WINDOW = Duration.ofHours(1);

	private final Cache<String, Bucket> buckets = Caffeine.newBuilder()
			.expireAfterAccess(LONGEST_WINDOW)
			.maximumSize(200_000)
			.build();

	public void check(String action, String who, int limit, Duration window) {
		if (window.compareTo(LONGEST_WINDOW) > 0) {
			throw new IllegalArgumentException("Window is longer than counters are kept");
		}
		Bucket bucket = buckets.get(action + '|' + who, key -> Bucket.builder()
				.addLimit(limits -> limits.capacity(limit).refillGreedy(limit, window))
				.build());
		if (!bucket.tryConsume(1)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS",
					"Too many attempts. Please wait a few minutes and try again.");
		}
	}
}
