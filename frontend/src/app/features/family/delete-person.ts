import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SaveFlow } from '../../shared/save-flow';
import { SaveProblems } from '../../shared/save-problems';
import { PersonDetails, UNKNOWN_DATE } from './family';
import { DeletionImpact, FamilyStore } from './family-store';
import { personUrl } from './person-url';

/** Shows who is affected before anything is deleted, and offers to keep the family joined. */
@Component({
  selector: 'app-delete-person',
  imports: [RouterLink, SaveProblems, TranslocoPipe],
  styleUrl: './forms.scss',
  template: `
    @if (person(); as person) {
      <h1>{{ 'deletePerson.heading' | transloco: { name: store.name(person) } }}</h1>
      @if (impact(); as impact) {
        @if (impact.parents.length + impact.partners.length + impact.children.length) {
          <p>{{ 'deletePerson.relatives' | transloco }}</p>
          <ul>
            @for (group of groups; track group) {
              @for (relative of impact[group]; track relative.id) {
                <li>{{ 'deletePerson.' + group | transloco: { name: store.name(store.index().person(relative.id)) } }}</li>
              }
            }
          </ul>
        }
        @if (impact.photos) {
          <p>{{ 'deletePerson.photos' | transloco: { count: impact.photos } }}</p>
        }
        @if (impact.splitsFamily) {
          <p><strong>{{ 'deletePerson.splits' | transloco }}</strong> {{ 'deletePerson.keepPlace' | transloco }}</p>
          <div class="actions">
            <button type="button" class="button" (click)="clear()">{{ 'deletePerson.clear' | transloco }}</button>
          </div>
        }
        <p>{{ 'deletePerson.permanent' | transloco }}</p>
        <div class="actions">
          <button type="button" class="button button--plain" (click)="remove()">{{ 'deletePerson.submit' | transloco }}</button>
          <a [routerLink]="back()">{{ 'common.cancel' | transloco }}</a>
        </div>
      }
      <app-save-problems [flow]="flow" />
    }
  `,
})
export class DeletePerson implements OnInit {
  readonly treeId = input.required<string>();
  readonly personId = input.required<string>();
  readonly from = input<string>();
  protected readonly store = inject(FamilyStore);
  private readonly router = inject(Router);
  protected readonly groups = ['parents', 'partners', 'children'] as const;
  protected readonly flow = new SaveFlow();
  protected readonly back = computed(() => personUrl(this.router, this.treeId(), Number(this.personId()), this.from()));
  protected readonly impact = signal<DeletionImpact | null>(null);
  protected readonly person = computed(() => this.store.index().person(Number(this.personId())));

  ngOnInit(): void {
    void this.flow.run(null, null, async () => this.impact.set(await this.store.deletionImpact(Number(this.personId()))));
  }

  protected remove(): Promise<void> {
    return this.flow.run(null, null, async () => {
      await this.store.deletePerson(this.person()!);
      await this.router.navigate(['/trees', this.treeId()], { queryParams: { view: this.from() === 'tree' ? null : 'list' } });
    });
  }

  /** Removes everything known about them but keeps their place, so both sides stay connected. */
  protected clear(): Promise<void> {
    return this.flow.run(null, null, async (accepted) => {
      const person = this.person()!;
      const blank: PersonDetails = {
        nameEn: null, nameHi: null, gender: 'UNKNOWN', birth: UNKNOWN_DATE, birthPlace: null, death: UNKNOWN_DATE,
        deathPlace: null, lifeStatus: 'UNKNOWN', occupation: null, biography: null, gotra: null,
      };
      await this.store.updatePerson(person, blank, accepted, true);
      await this.router.navigateByUrl(this.back());
    });
  }
}
