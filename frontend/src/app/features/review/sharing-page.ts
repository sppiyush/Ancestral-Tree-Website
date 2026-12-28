import { HttpClient, httpResource } from '@angular/common/http';
import { DOCUMENT, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Notice } from '../../shared/notice';
import { SaveFlow } from '../../shared/save-flow';
import { Visibility } from '../family/family';
import { FamilyStore } from '../family/family-store';
import { ReviewEvent, ReviewHistory } from './review-history';

/** Where an owner asks for a review and decides who can see the tree. */
@Component({
  selector: 'app-sharing-page',
  imports: [Notice, ReviewHistory, TranslocoPipe],
  template: `
    @if (store.tree(); as tree) {
      <h1>{{ 'sharing.heading' | transloco }}</h1>
      <section>
        <h2>{{ 'sharing.review' | transloco }}</h2>
        @if (tree.status === 'CHANGES_REQUESTED' && reason()) {
          <div class="reason">
            <p><strong>{{ 'sharing.changesTitle' | transloco }}</strong></p>
            <p class="words">{{ reason() }}</p>
          </div>
        }
        <p>{{ 'sharing.about.' + tree.status | transloco }}</p>
        @if (tree.status === 'DRAFT' || tree.status === 'CHANGES_REQUESTED') {
          @if (tree.people) {
            <label class="check"><input type="checkbox" [checked]="declared()" (change)="declared.set($any($event.target).checked)" />{{ 'sharing.declaration' | transloco }}</label>
            <app-notice [text]="submitting.problem() ? ('problems.' + submitting.problem() | transloco) : needed() && !declared() ? ('sharing.declarationNeeded' | transloco) : null" />
            <div><button type="button" class="button" [attr.aria-disabled]="submitting.busy()" (click)="submit()">{{ 'sharing.submit' | transloco }}</button></div>
          } @else {
            <p>{{ 'problems.EMPTY_TREE' | transloco }}</p>
          }
        }
        <app-notice kind="success" [text]="submitted() ? ('sharing.submitted' | transloco) : null" />
      </section>

      <section>
        <h2 id="who">{{ 'sharing.who' | transloco }}</h2>
        <div role="radiogroup" aria-labelledby="who" class="options">
          @for (option of options; track option) {
            <label [class.unavailable]="option === 'PUBLIC' && tree.status !== 'VERIFIED'">
              <input type="radio" name="visibility" [value]="option" [checked]="choice() === option" [disabled]="option === 'PUBLIC' && tree.status !== 'VERIFIED'" (change)="choice.set(option)" />
              <span><strong>{{ 'sharing.options.' + option | transloco }}</strong> {{ 'sharing.optionTexts.' + option | transloco }}</span>
            </label>
          }
        </div>
        @if (tree.visibility === 'PUBLIC' && tree.status !== 'VERIFIED') {
          <p>{{ 'sharing.publicPaused' | transloco }}</p>
        }
        @if (choice() !== 'PRIVATE') {
          <p class="reminder">{{ 'sharing.reminder' | transloco }}</p>
        }
        <app-notice [text]="sharing.problem() ? ('problems.' + sharing.problem() | transloco) : null" />
        <app-notice kind="success" [text]="saved() ? ('sharing.saved' | transloco) : null" />
        <div><button type="button" class="button" [attr.aria-disabled]="sharing.busy()" (click)="share()">{{ 'sharing.save' | transloco }}</button></div>
        @if (tree.visibility !== 'PRIVATE') {
          <label class="link">{{ 'sharing.link' | transloco }}
            <input readonly [value]="address()" (focus)="$any($event.target).select()" />
          </label>
        }
      </section>
      <app-review-history [events]="events.hasValue() ? events.value() : []" />
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-6); max-width: 44rem; }
    section { display: grid; gap: var(--space-4); }
    .check, .options label { display: grid; grid-template-columns: auto 1fr; gap: var(--space-3); padding-block: var(--space-2); }
    .check input, .options input { width: 1.4rem; height: 1.4rem; margin: 0.15rem 0 0; accent-color: var(--kajal); }
    .options label { padding: var(--space-3) var(--space-4); border-radius: var(--radius); cursor: pointer; }
    .options label:nth-child(odd) { background: var(--leaf-wash); }
    .options strong { display: block; }
    .unavailable { color: var(--kajal-soft); cursor: default; }
    .reason { display: grid; gap: var(--space-2); padding: var(--space-4); border: 1.5px solid var(--sindoor); border-radius: var(--radius); background: var(--sindoor-wash); }
    .words { white-space: pre-line; overflow-wrap: anywhere; }
    .link { display: grid; gap: var(--space-1); font-weight: 600; }
    .link input { width: 100%; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; font-weight: 400; }
  `,
})
export class SharingPage {
  readonly treeId = input.required<string>();
  protected readonly store = inject(FamilyStore);
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  protected readonly options: Visibility[] = ['PRIVATE', 'MEMBERS', 'PUBLIC'];
  protected readonly submitting = new SaveFlow();
  protected readonly sharing = new SaveFlow();
  protected readonly declared = signal(false);
  protected readonly needed = signal(false);
  protected readonly submitted = signal(false);
  protected readonly saved = signal(false);
  protected readonly choice = linkedSignal<Visibility>(() => this.store.tree()?.visibility ?? 'PRIVATE');
  protected readonly events = httpResource<ReviewEvent[]>(() => `/api/trees/${this.treeId()}/review-events`);
  protected readonly reason = computed(() => (this.events.hasValue() ? this.events.value().find((event) => event.reason)?.reason : null));
  protected readonly address = computed(() => `${this.document.location.origin}/trees/${this.treeId()}`);

  protected async submit(): Promise<void> {
    this.needed.set(true);
    if (!this.declared()) {
      return;
    }
    await this.submitting.run(null, null, async () => {
      await firstValueFrom(this.http.post(`/api/trees/${this.treeId()}/submit`, { declaration: true }));
      this.submitted.set(true);
      this.declared.set(false);
      this.needed.set(false);
      await this.store.refresh();
      this.events.reload();
    });
  }

  protected async share(): Promise<void> {
    this.saved.set(false);
    await this.sharing.run(null, null, async () => {
      await firstValueFrom(this.http.put(`/api/trees/${this.treeId()}/visibility`, { visibility: this.choice() }));
      await this.store.refresh();
      this.saved.set(true);
    });
  }
}
