import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { Tree, dayText } from '../family/family';
import { Districts } from '../trees/districts';

/** Says exactly what was checked, by whom and when, so that it is not mistaken for official proof. */
@Component({
  selector: 'app-review-badge',
  imports: [TranslocoPipe],
  template: `
    @if (tree().status === 'VERIFIED') {
      <details>
        <summary>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" /><circle cx="12" cy="12" r="8" /><path d="M8 12.5l2.8 2.8L16 9.5" /></svg>
          <span>{{ 'review.badge' | transloco }}</span>
        </summary>
        <p>{{ 'review.badgeText' | transloco: { district: districts.name(tree().districtId), date: date() } }}</p>
      </details>
      @if (tree().waiting) {
        <p class="waiting">{{ 'review.waiting' | transloco: { count: tree().waiting } }}</p>
      }
    } @else {
      <p class="waiting">{{ (tree().viewer === 'OWNER' || tree().viewer === 'MODERATOR' ? 'tree.status.' + tree().status : 'review.notReviewed') | transloco }}</p>
    }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--space-5); }
    summary { display: inline-flex; align-items: center; gap: var(--space-2); min-height: 2.75rem; color: var(--leaf); font-weight: 600; cursor: pointer; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary span { text-decoration: underline; text-underline-offset: 0.2em; }
    svg { flex: none; width: 1.6rem; height: 1.6rem; fill: none; stroke: var(--leaf); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
    path { stroke-width: 2.2; }
    details p { max-width: 40rem; padding-bottom: var(--space-3); }
    .waiting { color: var(--kajal-soft); }
  `,
})
export class ReviewBadge {
  readonly tree = input.required<Tree>();
  protected readonly districts = inject(Districts);
  private readonly language = inject(LanguageService);
  protected readonly date = computed(() => (this.tree().verifiedAt ? dayText(this.tree().verifiedAt!, this.language.current()) : ''));
}
