package in.bihartree.person;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface ParentChildRepository extends JpaRepository<ParentChild, Long> {

	@Query("select e from ParentChild e where e.treeId = :treeId order by e.id")
	List<ParentChild> findAllInTree(long treeId);

	@Query("select e from ParentChild e where e.treeId = :treeId and e.id = :id")
	Optional<ParentChild> findInTree(long treeId, long id);

	@Query("select e.treeId from ParentChild e where e.id = :id")
	Optional<Long> findTreeId(long id);
}
