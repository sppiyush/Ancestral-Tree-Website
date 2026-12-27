package in.bihartree.district;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class DistrictController {

	record DistrictResponse(int id, String slug, String nameEn, String nameHi) {
	}

	private final DistrictRepository districts;

	DistrictController(DistrictRepository districts) {
		this.districts = districts;
	}

	@GetMapping("/api/districts")
	List<DistrictResponse> list() {
		return districts.findAllByOrderByNameEn().stream()
				.map(d -> new DistrictResponse(d.getId(), d.getSlug(), d.getNameEn(), d.getNameHi()))
				.toList();
	}
}
