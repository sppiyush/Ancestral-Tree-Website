package in.bihartree.person;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface PartnershipRepository extends JpaRepository<Partnership, Long> {

	@Query("select e from Partnership e where e.treeId = :treeId order by e.id")
	List<Partnership> findAllInTree(long treeId);

	@Query("select e from Partnership e where e.treeId = :treeId and e.id = :id")
	Optional<Partnership> findInTree(long treeId, long id);

	@Query("select e.treeId from Partnership e where e.id = :id")
	Optional<Long> findTreeId(long id);
}
