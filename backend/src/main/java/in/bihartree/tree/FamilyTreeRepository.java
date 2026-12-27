package in.bihartree.tree;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface FamilyTreeRepository extends JpaRepository<FamilyTree, Long> {

	List<FamilyTree> findAllByOwnerIdOrderByIdDesc(long ownerId);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select t from FamilyTree t where t.id = :id")
	Optional<FamilyTree> lockById(long id);
}
