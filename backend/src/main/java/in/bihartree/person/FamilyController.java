package in.bihartree.person;

import in.bihartree.auth.CurrentUser;
import in.bihartree.person.FamilyService.DeletionImpact;
import in.bihartree.person.FamilyService.Relation;
import in.bihartree.person.FamilyService.RelationKind;
import in.bihartree.person.PersonView.GraphResponse;
import in.bihartree.person.PersonView.ParentLinkResponse;
import in.bihartree.person.PersonView.PartnershipResponse;
import in.bihartree.person.PersonView.PersonResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class FamilyController {

	record RelationRequest(@NotNull RelationKind kind, @NotNull Long toPersonId, ParentChild.Type parentType,
			Long otherPersonId, Set<Long> sharedParentIds, Long partnershipId, PartnershipDetails partnership) {

		Relation toRelation() {
			return new Relation(kind, toPersonId, parentType, otherPersonId, sharedParentIds, partnershipId, partnership);
		}
	}

	record AddPersonRequest(@NotNull @Valid PersonDetails details, @Valid RelationRequest relation,
			Set<String> acceptedWarnings) {
	}

	record UpdatePersonRequest(@NotNull Integer version, @NotNull @Valid PersonDetails details,
			Boolean removePhotos, Set<String> acceptedWarnings) {
	}

	record AddPartnershipRequest(@NotNull Long partner1Id, Long partner2Id, PartnershipDetails details,
			Set<String> acceptedWarnings) {
	}

	record UpdatePartnershipRequest(@NotNull Integer version, @NotNull PartnershipDetails details,
			Set<String> acceptedWarnings) {
	}

	record AddParentLinkRequest(@NotNull Long parentId, @NotNull Long childId, @NotNull ParentChild.Type type,
			Set<String> acceptedWarnings) {
	}

	record UpdateParentLinkRequest(@NotNull ParentChild.Type type, Set<String> acceptedWarnings) {
	}

	private final FamilyService family;

	FamilyController(FamilyService family) {
		this.family = family;
	}

	@GetMapping("/trees/{treeId}/graph")
	GraphResponse graph(@PathVariable long treeId, @AuthenticationPrincipal CurrentUser user) {
		return family.graph(treeId, CurrentUser.idOf(user));
	}

	@PostMapping("/trees/{treeId}/people")
	@ResponseStatus(HttpStatus.CREATED)
	PersonResponse addPerson(@PathVariable long treeId, @Valid @RequestBody AddPersonRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PersonView.of(family.addPerson(treeId, user.id(), body.details(),
				body.relation() == null ? null : body.relation().toRelation(), orEmpty(body.acceptedWarnings())));
	}

	@GetMapping("/people/{id}")
	PersonResponse person(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		return family.person(id, CurrentUser.idOf(user));
	}

	@PutMapping("/people/{id}")
	PersonResponse updatePerson(@PathVariable long id, @Valid @RequestBody UpdatePersonRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PersonView.of(family.updatePerson(id, user.id(), body.version(), body.details(),
				Boolean.TRUE.equals(body.removePhotos()), orEmpty(body.acceptedWarnings())));
	}

	@GetMapping("/people/{id}/deletion-impact")
	DeletionImpact deletionImpact(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		return family.deletionImpact(id, user.id());
	}

	@DeleteMapping("/people/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void deletePerson(@PathVariable long id, @RequestParam int version, @AuthenticationPrincipal CurrentUser user) {
		family.deletePerson(id, user.id(), version);
	}

	@PostMapping("/trees/{treeId}/partnerships")
	@ResponseStatus(HttpStatus.CREATED)
	PartnershipResponse addPartnership(@PathVariable long treeId, @Valid @RequestBody AddPartnershipRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PersonView.of(family.addPartnership(treeId, user.id(), body.partner1Id(), body.partner2Id(),
				body.details() == null ? PartnershipDetails.NOTHING_KNOWN : body.details(), orEmpty(body.acceptedWarnings())));
	}

	@PutMapping("/partnerships/{id}")
	PartnershipResponse updatePartnership(@PathVariable long id, @Valid @RequestBody UpdatePartnershipRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PersonView.of(family.updatePartnership(id, user.id(), body.version(), body.details(),
				orEmpty(body.acceptedWarnings())));
	}

	@DeleteMapping("/partnerships/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void deletePartnership(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		family.deletePartnership(id, user.id());
	}

	@PostMapping("/trees/{treeId}/parent-links")
	@ResponseStatus(HttpStatus.CREATED)
	ParentLinkResponse addParentLink(@PathVariable long treeId, @Valid @RequestBody AddParentLinkRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PersonView.of(family.addParentLink(treeId, user.id(), body.parentId(), body.childId(), body.type(),
				orEmpty(body.acceptedWarnings())));
	}

	@PutMapping("/parent-links/{id}")
	ParentLinkResponse updateParentLink(@PathVariable long id, @Valid @RequestBody UpdateParentLinkRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		return PersonView.of(family.updateParentLink(id, user.id(), body.type(), orEmpty(body.acceptedWarnings())));
	}

	@DeleteMapping("/parent-links/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void deleteParentLink(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		family.deleteParentLink(id, user.id());
	}

	private static Set<String> orEmpty(Set<String> accepted) {
		return accepted == null ? Set.of() : accepted;
	}
}
