import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tree } from '../family/family';
import { Districts } from '../trees/districts';

@Component({
  selector: 'app-moderation-queue',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <h1>{{ 'moderate.queue' | transloco }}</h1>
    @if (queue.error()) {
      <p role="alert">{{ 'common.loadFailed' | transloco }} <button type="button" class="link-button" (click)="queue.reload()">{{ 'common.retry' | transloco }}</button></p>
    } @else if (queue.hasValue()) {
      @if (queue.value().length) {
        <ul>
          @for (tree of queue.value(); track tree.id) {
            <li>
              <a [routerLink]="['/trees', tree.id, 'review']">{{ 'tree.title' | transloco: { name: tree.familyName } }}</a>
              <span>{{ [tree.village, districts.name(tree.districtId)].filter(present).join(', ') }}</span>
              <span>{{ tree.status === 'SUBMITTED' ? ('moderate.wholeTree' | transloco: { count: tree.people }) : ('review.waiting' | transloco: { count: tree.waiting }) }}</span>
            </li>
          }
        </ul>
      } @else {
        <p>{{ 'moderate.empty' | transloco }}</p>
      }
    } @else {
      <p role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: grid; gap: 0 var(--space-5); padding-block: var(--space-4); padding-inline: var(--space-4); border-radius: var(--radius); }
    li:nth-child(odd) { background: var(--leaf-wash); }
    li a { font: 400 1.4rem/1.4 var(--font-display); overflow-wrap: anywhere; }
    li span { color: var(--kajal-soft); }
    @media (min-width: 48rem) { li { grid-template-columns: 1.4fr 1.4fr 1fr; align-items: baseline; } }
  `,
})
export class ModerationQueue {
  protected readonly districts = inject(Districts);
  protected readonly present = Boolean;
  protected readonly queue = httpResource<Pick<Tree, 'id' | 'districtId' | 'familyName' | 'village' | 'status' | 'people' | 'waiting'>[]>(
    () => '/api/moderation/queue',
  );
}
