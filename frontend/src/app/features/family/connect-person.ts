import { Component, computed, inject, input } from '@angular/core';
import { NonNullableFormBuilder } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { Choice, Option } from '../../shared/choice';
import { Picker } from '../../shared/picker';
import { SaveFlow } from '../../shared/save-flow';
import { SaveProblems } from '../../shared/save-problems';
import { ParentType, byBirth, lifeSpan } from './family';
import { FamilyStore } from './family-store';
import { personUrl } from './person-url';

/** Relates two people who are both in the tree already, such as cousins who marry. */
@Component({
  selector: 'app-connect-person',
  imports: [Choice, Picker, RouterLink, SaveProblems, TranslocoPipe],
  styleUrl: './forms.scss',
  template: `
    @if (person(); as person) {
      <h1>{{ 'connect.heading' | transloco: { name: store.name(person) } }}</h1>
      <form (submit)="save($event)" novalidate>
        <app-picker label="connect.who" [control]="other" [options]="people()" />
        <app-choice label="connect.relation" [control]="kind" [options]="kinds" />
        @if (chosenKind() !== 'PARTNER') {
          <app-choice [label]="chosenKind() === 'CHILD' ? 'addPerson.childType' : 'addPerson.parentType'" [control]="type" [options]="types()" />
        }
        <app-save-problems [flow]="flow" />
        <div class="actions">
          <button class="button" [attr.aria-disabled]="flow.busy()">{{ 'connect.submit' | transloco }}</button>
          <a [routerLink]="back()">{{ 'common.cancel' | transloco }}</a>
        </div>
      </form>
    }
  `,
})
export class ConnectPerson {
  readonly treeId = input.required<string>();
  readonly personId = input.required<string>();
  readonly from = input<string>();
  protected readonly store = inject(FamilyStore);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly flow = new SaveFlow();
  protected readonly back = computed(() => personUrl(this.router, this.treeId(), Number(this.personId()), this.from()));
  protected readonly other = this.forms.control('');
  protected readonly kind = this.forms.control('PARTNER');
  protected readonly type = this.forms.control<string>('BIOLOGICAL');
  protected readonly chosenKind = toSignal(this.kind.valueChanges, { initialValue: this.kind.value });
  protected readonly person = computed(() => this.store.index().person(Number(this.personId())));
  protected readonly kinds: Option[] = ['PARTNER', 'PARENT', 'CHILD'].map((value) => ({ value, label: `connect.kinds.${value}` }));
  protected readonly types = computed<Option[]>(() =>
    ['BIOLOGICAL', 'ADOPTED', 'STEP'].map((value) => ({
      value,
      label: `addPerson.${this.chosenKind() === 'CHILD' ? 'childTypes' : 'parentTypes'}.${value}`,
    })),
  );
  protected readonly people = computed<Option[]>(() => [
    { value: '', label: 'connect.choose' },
    ...this.store
      .graph()
      .people.filter((person) => person.id !== Number(this.personId()))
      .sort(byBirth)
      .map((person) => {
        const years = lifeSpan(person.details, this.language.current());
        return { value: String(person.id), label: this.store.name(person) + (years ? ` (${years})` : ''), plain: true };
      }),
  ]);

  protected save(event: Event): Promise<void> {
    event.preventDefault();
    return this.flow.run(null, event.target, async (accepted) => {
      const me = Number(this.personId());
      const other = Number(this.other.value);
      if (!other) {
        this.flow.problem.set('CHOOSE_PERSON');
        return;
      }
      const type = this.type.value as ParentType;
      if (this.kind.value === 'PARTNER') {
        await this.store.addPartnership(me, other, accepted);
      } else if (this.kind.value === 'PARENT') {
        await this.store.addParentLink(other, me, type, accepted);
      } else {
        await this.store.addParentLink(me, other, type, accepted);
      }
      await this.router.navigateByUrl(this.back());
    });
  }
}
