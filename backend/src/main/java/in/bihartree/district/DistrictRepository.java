package in.bihartree.district;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DistrictRepository extends JpaRepository<District, Integer> {

	List<District> findAllByOrderByNameEn();
}
