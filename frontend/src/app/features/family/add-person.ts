import { Component, OnInit, computed, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Choice, Option } from '../../shared/choice';
import { Picker } from '../../shared/picker';
import { SaveFlow } from '../../shared/save-flow';
import { SaveProblems } from '../../shared/save-problems';
import { DateField, dateForm, readDate } from './date-field';
import { EndReason, ParentType, PartnershipDetails, Person, Relation, RelationKind, UNKNOWN_DATE } from './family';
import { FamilyStore } from './family-store';
import { personUrl } from './person-url';
import { PersonFields, personForm, readPerson } from './person-fields';

const KINDS: Record<string, RelationKind> = { parent: 'PARENT', partner: 'PARTNER', child: 'CHILD', sibling: 'SIBLING' };

/** Adds a person, usually as a relative of someone already in the tree. */
@Component({
  selector: 'app-add-person',
  imports: [Choice, DateField, PersonFields, Picker, ReactiveFormsModule, RouterLink, SaveProblems, TranslocoPipe],
  styleUrl: './forms.scss',
  template: `
    <h1>{{ heading() | transloco: { name: store.name(relative()) } }}</h1>
    @if (!relative()) {
      <p>{{ (store.graph().people.length ? 'addPerson.unconnected' : 'addPerson.firstIntro') | transloco }}</p>
    }
    <form (submit)="save($event)" novalidate>
      <app-person-fields [form]="form">
        @switch (kind()) {
          @case ('CHILD') {
            @if (partnerOptions().length > 1) {
              <app-picker label="addPerson.otherParent" [control]="other" [options]="partnerOptions()" />
            }
            <app-choice label="addPerson.childType" [control]="type" [options]="childTypes" />
          }
          @case ('PARENT') {
            @if (parentOptions().length > 1) {
              <app-picker label="addPerson.partnerOfParent" [control]="other" [options]="parentOptions()" />
            }
            <app-choice label="addPerson.parentType" [control]="type" [options]="parentTypes" />
          }
          @case ('PARTNER') {
            @if (unknownPartners().length > 1) {
              <app-picker label="addPerson.unknownPartner" [control]="partnership" [options]="unknownPartners()" />
            }
            <app-date-field label="marriage.start" [form]="start" />
            <app-choice label="marriage.ended" [control]="endReason" [options]="endReasons" />
          }
          @case ('SIBLING') {
            @if (parents().length) {
              <fieldset class="checks">
                <legend>{{ 'addPerson.sharedParents' | transloco }}</legend>
                @for (parent of parents(); track parent.person.id) {
                  <label>
                    <input type="checkbox" [checked]="shared.has(parent.person.id)" (change)="toggle(parent.person.id)" />
                    {{ store.name(parent.person) }}
                  </label>
                }
              </fieldset>
            } @else {
              <p class="quiet">{{ 'addPerson.siblingWithoutParents' | transloco: { name: store.name(relative()) } }}</p>
            }
          }
        }
      </app-person-fields>
      <app-save-problems [flow]="flow" />
      <div class="actions">
        <button class="button" [attr.aria-disabled]="flow.busy()">{{ 'addPerson.submit' | transloco }}</button>
        <a [routerLink]="back()">{{ 'common.cancel' | transloco }}</a>
      </div>
    </form>
  `,
})
export class AddPerson implements OnInit {
  readonly treeId = input.required<string>();
  readonly relation = input<string>();
  readonly to = input<string>();
  readonly from = input<string>();

  protected readonly store = inject(FamilyStore);
  private readonly router = inject(Router);
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly flow = new SaveFlow();
  protected readonly form = personForm(this.forms);
  protected readonly type = this.forms.control<string>('BIOLOGICAL');
  protected readonly other = this.forms.control('');
  protected readonly partnership = this.forms.control('');
  protected readonly start = dateForm(this.forms);
  protected readonly endReason = this.forms.control('');
  protected readonly shared = new Set<number>();

  protected readonly relative = computed<Person | undefined>(() => this.store.index().person(Number(this.to())));
  protected readonly kind = computed(() => (this.relative() ? KINDS[this.relation() ?? ''] : undefined));
  protected readonly parents = computed(() => (this.relative() ? this.store.index().parents(this.relative()!.id) : []));
  private readonly couples = computed(() => (this.relative() ? this.store.index().partnerships(this.relative()!.id) : []));
  protected readonly heading = computed(() =>
    this.kind() ? `addPerson.${this.kind()}` : this.store.graph().people.length ? 'addPerson.other' : 'addPerson.first',
  );
  protected readonly back = computed(() => personUrl(this.router, this.treeId(), this.relative()?.id, this.from()));

  protected readonly partnerOptions = computed<Option[]>(() => [
    ...new Map(this.couples().filter((c) => c.partner).map((c) => [c.partner!.id, this.option(c.partner!)])).values(),
    { value: '', label: 'addPerson.notKnown' },
  ]);
  protected readonly parentOptions = computed<Option[]>(() => [
    ...this.parents().map((parent) => this.option(parent.person)),
    { value: '', label: 'addPerson.notPartners' },
  ]);
  protected readonly unknownPartners = computed<Option[]>(() => [
    ...this.couples()
      .filter((couple) => !couple.partner)
      .map(({ partnership }) => ({
        value: String(partnership.id),
        label: this.store.index().childrenOfPartnership(partnership.id).map((child) => this.store.name(child)).join(', '),
        plain: true,
      })),
    { value: '', label: 'addPerson.newPartner' },
  ]);

  protected readonly childTypes = this.options('childTypes');
  protected readonly parentTypes = this.options('parentTypes');
  protected readonly endReasons: Option[] = ['', 'DEATH', 'DIVORCE', 'SEPARATION'].map((value) => ({
    value,
    label: `marriage.reasons.${value || 'NONE'}`,
  }));

  ngOnInit(): void {
    this.parents().forEach((parent) => this.shared.add(parent.person.id));
    // Suggest the obvious answer only when there is exactly one.
    if (this.kind() === 'CHILD' && this.partnerOptions().length === 2) {
      this.other.setValue(this.partnerOptions()[0].value);
    }
    if (this.kind() === 'PARENT' && this.parents().length === 1) {
      const couples = this.store.index().partnerships(this.parents()[0].person.id);
      if (!couples.some((couple) => couple.partner)) {
        this.other.setValue(this.parentOptions()[0].value);
      }
    }
    if (this.kind() === 'PARTNER' && this.unknownPartners().length === 2) {
      this.partnership.setValue(this.unknownPartners()[0].value);
    }
  }

  protected toggle(id: number): void {
    if (!this.shared.delete(id)) {
      this.shared.add(id);
    }
  }

  protected save(event: Event): Promise<void> {
    event.preventDefault();
    const everything = this.forms.group({ person: this.form, start: this.start });
    return this.flow.run(everything, event.target, async (accepted) => {
      const added = await this.store.addPerson(readPerson(this.form), this.readRelation(), accepted);
      const next = personUrl(this.router, this.treeId(), this.relative()?.id ?? added.id, this.from());
      await this.router.navigateByUrl(next, { state: { added: added.id } });
    });
  }

  private readRelation(): Relation | null {
    const kind = this.kind();
    if (!kind) {
      return null;
    }
    const relation: Relation = { kind, toPersonId: this.relative()!.id };
    if (kind === 'CHILD' || kind === 'PARENT') {
      relation.parentType = this.type.value as ParentType;
      relation.otherPersonId = Number(this.other.value) || undefined;
    }
    if (kind === 'PARTNER') {
      relation.partnershipId = Number(this.partnership.value) || undefined;
      relation.partnership = {
        start: readDate(this.start),
        end: UNKNOWN_DATE,
        endReason: (this.endReason.value || null) as EndReason | null,
      } satisfies PartnershipDetails;
    }
    if (kind === 'SIBLING') {
      relation.sharedParentIds = [...this.shared];
    }
    return relation;
  }

  private option(person: Person): Option {
    return { value: String(person.id), label: this.store.name(person), plain: true };
  }

  private options(group: string): Option[] {
    return ['BIOLOGICAL', 'ADOPTED', 'STEP'].map((value) => ({ value, label: `addPerson.${group}.${value}` }));
  }
}
