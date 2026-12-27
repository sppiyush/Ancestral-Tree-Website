package in.bihartree.photo;

import in.bihartree.photo.PhotoStorage.Size;
import java.util.List;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

/** Every photo in a tree, for its owner's export. It checks nothing: always ask TreeAccess about the tree first. */
@Component
public class PhotoExport {

	public record Item(long id, Object details, Resource file) {
	}

	private final PhotoRepository photos;
	private final PhotoStorage storage;

	PhotoExport(PhotoRepository photos, PhotoStorage storage) {
		this.photos = photos;
		this.storage = storage;
	}

	public List<Item> inTree(long treeId) {
		return photos.findAllInTree(treeId).stream().map(photo -> new Item(photo.getId(),
				PhotoController.PhotoResponse.of(photo), storage.open(photo.getStorageKey(), Size.FULL))).toList();
	}
}
