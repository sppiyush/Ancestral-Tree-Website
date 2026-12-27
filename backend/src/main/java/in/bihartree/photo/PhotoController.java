package in.bihartree.photo;

import in.bihartree.auth.CurrentUser;
import in.bihartree.person.PartialDate;
import in.bihartree.photo.Photo.LifeStage;
import in.bihartree.photo.PhotoService.Details;
import in.bihartree.photo.PhotoStorage.Size;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
class PhotoController {

	record PhotoRequest(@jakarta.validation.constraints.Size(max = 500, message = "That is too long.") String caption,
			PartialDate taken, LifeStage lifeStage, Boolean profile) {

		Details toDetails() {
			return new Details(caption, taken, lifeStage, Boolean.TRUE.equals(profile));
		}
	}

	record UpdatePhotoRequest(@NotNull Integer version, @NotNull @Valid PhotoRequest details) {
	}

	record PhotoResponse(long id, long personId, int version, String caption, PartialDate taken, LifeStage lifeStage,
			boolean profile, int width, int height) {

		static PhotoResponse of(Photo photo) {
			return new PhotoResponse(photo.getId(), photo.getPersonId(), photo.getVersion(), photo.getCaption(),
					photo.getTaken(), photo.getLifeStage(), photo.isProfile(), photo.getWidth(), photo.getHeight());
		}
	}

	private final PhotoService photos;
	private final PhotoStorage storage;

	PhotoController(PhotoService photos, PhotoStorage storage) {
		this.photos = photos;
		this.storage = storage;
	}

	@GetMapping("/people/{personId}/photos")
	List<PhotoResponse> ofPerson(@PathVariable long personId, @AuthenticationPrincipal CurrentUser user) {
		return photos.ofPerson(personId, CurrentUser.idOf(user)).stream().map(PhotoResponse::of).toList();
	}

	@PostMapping(path = "/people/{personId}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	PhotoResponse add(@PathVariable long personId, @RequestPart MultipartFile file,
			@Valid @RequestPart PhotoRequest details, @AuthenticationPrincipal CurrentUser user) throws IOException {
		if (file.getSize() > PhotoProcessor.MAX_BYTES) {
			throw PhotoProcessor.tooLarge();
		}
		return PhotoResponse.of(photos.add(personId, user.id(), file.getBytes(), details.toDetails()));
	}

	@PutMapping("/photos/{id}")
	PhotoResponse update(@PathVariable long id, @Valid @RequestBody UpdatePhotoRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PhotoResponse.of(photos.update(id, user.id(), body.version(), body.details().toDetails()));
	}

	@DeleteMapping("/photos/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		photos.delete(id, user.id());
	}

	/** Browsers may keep a copy but must ask each time, so losing access takes effect at once. */
	@GetMapping("/photos/{id}/file")
	ResponseEntity<Resource> file(@PathVariable long id, @RequestParam(defaultValue = "full") String size,
			@AuthenticationPrincipal CurrentUser user) {
		Photo photo = photos.photo(id, CurrentUser.idOf(user));
		Size wanted = size.equals("thumb") ? Size.THUMB : Size.FULL;
		return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noCache().cachePrivate())
				.eTag(photo.getStorageKey() + '-' + wanted.name().toLowerCase(Locale.ROOT))
				.body(storage.open(photo.getStorageKey(), wanted));
	}
}
