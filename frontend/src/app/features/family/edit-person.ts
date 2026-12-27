import { Component, OnInit, computed, inject, input } from '@angular/core';
import { NonNullableFormBuilder } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SaveFlow } from '../../shared/save-flow';
import { SaveProblems } from '../../shared/save-problems';
import { Person } from './family';
import { FamilyStore } from './family-store';
import { personUrl } from './person-url';
import { PersonFields, PersonForm, personForm, readPerson } from './person-fields';

@Component({
  selector: 'app-edit-person',
  imports: [PersonFields, RouterLink, SaveProblems, TranslocoPipe],
  styleUrl: './forms.scss',
  template: `
    @if (person; as original) {
      <h1>{{ 'editPerson.heading' | transloco: { name: store.name(original) } }}</h1>
      <form (submit)="save($event)" novalidate>
        <app-person-fields [form]="form" [showAll]="true" />
        <app-save-problems [flow]="flow" />
        <div class="actions">
          <button class="button" [attr.aria-disabled]="flow.busy()">{{ 'common.save' | transloco }}</button>
          <a [routerLink]="back()">{{ 'common.cancel' | transloco }}</a>
        </div>
      </form>
    } @else {
      <h1>{{ 'person.missing' | transloco }}</h1>
      <p><a [routerLink]="['/trees', treeId()]">{{ 'person.backToAll' | transloco }}</a></p>
    }
  `,
})
export class EditPerson implements OnInit {
  readonly treeId = input.required<string>();
  readonly personId = input.required<string>();
  readonly from = input<string>();
  protected readonly store = inject(FamilyStore);
  private readonly router = inject(Router);
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly flow = new SaveFlow();
  protected readonly back = computed(() => personUrl(this.router, this.treeId(), Number(this.personId()), this.from()));
  /** As it was when the form opened, so a change made elsewhere is noticed when saving. */
  protected person?: Person;
  protected form: PersonForm = personForm(this.forms);

  ngOnInit(): void {
    this.person = this.store.index().person(Number(this.personId()));
    this.form = personForm(this.forms, this.person?.details);
  }

  protected save(event: Event): Promise<void> {
    event.preventDefault();
    return this.flow.run(this.form, event.target, async (accepted) => {
      await this.store.updatePerson(this.person!, readPerson(this.form), accepted);
      await this.router.navigateByUrl(this.back());
    });
  }
}
