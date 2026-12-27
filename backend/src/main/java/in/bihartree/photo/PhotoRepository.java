package in.bihartree.photo;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface PhotoRepository extends JpaRepository<Photo, Long> {

	@Query("select p from Photo p where p.treeId = :treeId and p.personId = :personId order by p.id")
	List<Photo> findAllOfPerson(long treeId, long personId);

	@Query("select p from Photo p where p.treeId = :treeId order by p.id")
	List<Photo> findAllInTree(long treeId);

	@Query("select p from Photo p where p.treeId = :treeId and p.id = :id")
	Optional<Photo> findInTree(long treeId, long id);

	@Query("select p.treeId from Photo p where p.id = :id")
	Optional<Long> findTreeId(long id);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("update Photo p set p.profile = false where p.personId = :personId and p.profile = true")
	void clearProfile(long personId);
}
