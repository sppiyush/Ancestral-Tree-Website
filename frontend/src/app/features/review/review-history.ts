import { Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { dayText } from '../family/family';
import { FamilyStore } from '../family/family-store';

export interface ReviewEvent {
  personId: number | null;
  fromStatus: string;
  toStatus: string;
  reason: string | null;
  createdAt: string;
}

@Component({
  selector: 'app-review-history',
  imports: [TranslocoPipe],
  template: `
    @if (events().length) {
      <h2>{{ 'review.history' | transloco }}</h2>
      <ol>
        @for (event of events(); track $index) {
          <li>
            <span class="when">{{ day(event.createdAt) }}</span>
            <span>
              {{ 'review.events.' + (event.toStatus === 'VERIFIED' && event.fromStatus === 'NEEDS_REVIEW' ? 'PERSON' : event.toStatus) | transloco: { name: name(event.personId) } }}
              @if (event.reason) {
                <q>{{ event.reason }}</q>
              }
            </span>
          </li>
        }
      </ol>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-3); }
    ol { margin: 0; padding: 0; list-style: none; }
    li { display: flex; flex-wrap: wrap; gap: 0 var(--space-5); padding-block: var(--space-3); padding-inline: var(--space-4); border-radius: var(--radius); }
    li:nth-child(odd) { background: var(--leaf-wash); }
    .when { min-width: 11rem; color: var(--kajal-soft); }
    q { display: block; white-space: pre-line; overflow-wrap: anywhere; }
  `,
})
export class ReviewHistory {
  readonly events = input.required<ReviewEvent[]>();
  private readonly store = inject(FamilyStore);
  private readonly language = inject(LanguageService);

  protected day(when: string): string {
    return dayText(when, this.language.current());
  }

  protected name(id: number | null): string {
    return this.store.name(id === null ? null : this.store.index().person(id));
  }
}
