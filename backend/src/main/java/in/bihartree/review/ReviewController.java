package in.bihartree.review;

import in.bihartree.auth.CurrentUser;
import in.bihartree.review.ReviewService.QueueItem;
import in.bihartree.review.ReviewService.ReviewDetail;
import in.bihartree.tree.ReviewLog;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class ReviewController {

	record SubmitRequest(@NotNull(message = "Please confirm the declaration.")
			@AssertTrue(message = "Please confirm the declaration.") Boolean declaration) {
	}

	record VerifyRequest(@NotNull Integer revision) {
	}

	record ChangesRequest(@NotNull Integer revision,
			@NotBlank(message = "Please say what needs to change.") @Size(max = 1000, message = "That is too long.") String reason) {
	}

	private final ReviewService reviews;

	ReviewController(ReviewService reviews) {
		this.reviews = reviews;
	}

	@PostMapping("/trees/{id}/submit")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void submit(@PathVariable long id, @Valid @RequestBody SubmitRequest body, @AuthenticationPrincipal CurrentUser user) {
		reviews.submit(id, user.id());
	}

	@GetMapping("/trees/{id}/review-events")
	List<ReviewLog.Event> events(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		return reviews.events(id, user.id());
	}

	@GetMapping("/moderation/queue")
	List<QueueItem> queue(@AuthenticationPrincipal CurrentUser user) {
		return reviews.queue(user.id());
	}

	@GetMapping("/moderation/trees/{id}")
	ReviewDetail detail(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		return reviews.detail(id, user.id());
	}

	@PostMapping("/moderation/trees/{id}/verify")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void verify(@PathVariable long id, @Valid @RequestBody VerifyRequest body, @AuthenticationPrincipal CurrentUser user) {
		reviews.verify(id, user.id(), body.revision());
	}

	@PostMapping("/moderation/trees/{id}/request-changes")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void requestChanges(@PathVariable long id, @Valid @RequestBody ChangesRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		reviews.requestChanges(id, user.id(), body.revision(), body.reason().strip());
	}

	@PostMapping("/moderation/trees/{id}/people/{personId}/verify")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void verifyPerson(@PathVariable long id, @PathVariable long personId, @Valid @RequestBody VerifyRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		reviews.verifyPerson(id, personId, user.id(), body.revision());
	}
}
