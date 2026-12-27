package in.bihartree.privacy;

import in.bihartree.auth.Accounts;
import in.bihartree.auth.AppUser;
import in.bihartree.auth.CurrentUser;
import in.bihartree.common.RateLimiter;
import in.bihartree.person.PersonLookup;
import in.bihartree.photo.PhotoExport;
import in.bihartree.tree.ReviewLog;
import in.bihartree.tree.TreeController;
import in.bihartree.tree.TreeController.TreeResponse;
import in.bihartree.tree.TreeDeletion;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/** Lets people take their data with them, and delete all of it. */
@RestController
@RequestMapping("/api/account")
class AccountController {

	record DeleteRequest(@NotBlank(message = "Please enter your password.") @Size(max = 128) String password) {
	}

	record AccountExport(String name, String email, List<TreeExport> trees) {
	}

	record TreeExport(TreeResponse tree, Object family, List<Object> photos, List<ReviewLog.Event> reviews) {
	}

	private static final Logger log = LoggerFactory.getLogger(AccountController.class);

	private final Accounts accounts;
	private final TreeController trees;
	private final PersonLookup people;
	private final PhotoExport photos;
	private final ReviewLog reviews;
	private final TreeDeletion deletion;
	private final RateLimiter limiter;
	private final TransactionTemplate transaction;
	private final JsonMapper json;

	AccountController(Accounts accounts, TreeController trees, PersonLookup people, PhotoExport photos, ReviewLog reviews,
			TreeDeletion deletion, RateLimiter limiter, TransactionTemplate transaction, JsonMapper json) {
		this.accounts = accounts;
		this.trees = trees;
		this.people = people;
		this.photos = photos;
		this.reviews = reviews;
		this.deletion = deletion;
		this.limiter = limiter;
		this.transaction = transaction;
		this.json = json;
	}

	/** One ZIP with everything as readable JSON, and each photo as photos/(its ID).jpg. */
	@GetMapping("/export")
	void export(@AuthenticationPrincipal CurrentUser user, HttpServletResponse response) throws IOException {
		limiter.check("export", String.valueOf(user.id()), 10, Duration.ofHours(1));
		AppUser account = accounts.get(user.id());
		List<PhotoExport.Item> files = new ArrayList<>();
		List<TreeExport> contents = trees.mine(user).stream().map(tree -> {
			List<PhotoExport.Item> own = photos.inTree(tree.id());
			files.addAll(own);
			return new TreeExport(tree, people.everythingIn(tree.id()), own.stream().map(PhotoExport.Item::details).toList(),
					reviews.of(tree.id()));
		}).toList();
		byte[] data = json.writerWithDefaultPrettyPrinter()
				.writeValueAsBytes(new AccountExport(account.getName(), account.getEmail(), contents));

		response.setContentType("application/zip");
		response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"bihar-family-tree.zip\"");
		try (ZipOutputStream zip = new ZipOutputStream(response.getOutputStream())) {
			zip.putNextEntry(new ZipEntry("family.json"));
			zip.write(data);
			zip.closeEntry();
			for (PhotoExport.Item item : files) {
				if (!item.file().exists()) {
					log.warn("Photo {} has no file, so it was left out of an export", item.id());
					continue;
				}
				zip.putNextEntry(new ZipEntry("photos/" + item.id() + ".jpg"));
				try (InputStream in = item.file().getInputStream()) {
					in.transferTo(zip);
				}
				zip.closeEntry();
			}
		}
	}

	/** Deletes every tree, person and photo along with the account. */
	@PostMapping("/delete")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@Valid @RequestBody DeleteRequest body, @AuthenticationPrincipal CurrentUser user) {
		limiter.check("delete-account", String.valueOf(user.id()), 10, Duration.ofMinutes(15));
		accounts.requirePassword(user.id(), body.password());
		transaction.executeWithoutResult(tx -> {
			deletion.deleteAllOwnedBy(user.id());
			accounts.delete(user.id());
		});
		accounts.endSessions(user.id());
	}
}
