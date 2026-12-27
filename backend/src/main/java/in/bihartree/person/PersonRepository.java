package in.bihartree.person;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

interface PersonRepository extends JpaRepository<Person, Long> {

	@Query("select e from Person e where e.treeId = :treeId order by e.id")
	List<Person> findAllInTree(long treeId);

	@Query("select e from Person e where e.treeId = :treeId and e.id = :id")
	Optional<Person> findInTree(long treeId, long id);

	@NativeQuery("select count(*) from photo where person_id = :id")
	long countPhotos(long id);

	@Query("select e.treeId from Person e where e.id = :id")
	Optional<Long> findTreeId(long id);
}
