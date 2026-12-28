import { Component, computed, effect, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map, startWith } from 'rxjs';
import { ReviewBadge } from '../review/review-badge';
import { Districts } from '../trees/districts';
import { Viewer } from './family';
import { FamilyStore } from './family-store';

/** Loads one tree for all the pages inside it. */
@Component({
  selector: 'app-tree-shell',
  imports: [ReviewBadge, RouterLink, RouterOutlet, TranslocoPipe],
  providers: [FamilyStore],
  template: `
    @if (store.tree(); as tree) {
      <div class="tree">
        <p class="name"><a [routerLink]="['/trees', tree.id]">{{ 'tree.title' | transloco: { name: tree.familyName } }}</a></p>
        <p>{{ place() }}</p>
        <div class="links">
          @if (tree.viewer === 'OWNER') {
            <a [routerLink]="['/trees', tree.id, 'share']">{{ 'tree.sharing' | transloco }}</a>
            <a [routerLink]="['/trees', tree.id, 'edit']">{{ 'tree.settings' | transloco }}</a>
          } @else if (tree.viewer === 'MODERATOR') {
            <a [routerLink]="['/trees', tree.id, 'review']">{{ 'tree.review' | transloco }}</a>
          }
        </div>
        <app-review-badge [tree]="tree" />
      </div>
      @if (!only() || only() === tree.viewer) {
        <router-outlet />
      } @else {
        <h1>{{ 'tree.notYours' | transloco }}</h1>
        <p><a [routerLink]="['/trees', tree.id]">{{ 'person.backToAll' | transloco }}</a></p>
      }
      @if (tree.viewer === 'MEMBER' || tree.viewer === 'VISITOR') {
        <p class="about">{{ 'tree.livingHidden' | transloco }} <a routerLink="/removal-request" [queryParams]="{ tree: tree.id }">{{ 'tree.askRemoval' | transloco }}</a></p>
      }
    } @else if (store.failure() === 'missing') {
      <h1>{{ 'tree.missing' | transloco }}</h1>
      <p>{{ 'tree.missingText' | transloco }}</p>
      <p><a routerLink="/trees">{{ 'nav.trees' | transloco }}</a></p>
    } @else if (store.failure()) {
      <h1>{{ 'common.loadFailed' | transloco }}</h1>
      <p><button type="button" class="button" (click)="store.refresh()">{{ 'common.retry' | transloco }}</button></p>
    } @else {
      <p role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); }
    router-outlet { display: none; } /* otherwise it takes a row of the grid */
    .tree { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--space-5); padding: var(--space-3) var(--space-4); border-radius: var(--radius); background: var(--leaf-wash); }
    .name { font: 400 1.35rem/1.4 var(--font-display); overflow-wrap: anywhere; }
    .name a { color: inherit; text-decoration: none; }
    .links { display: flex; flex-wrap: wrap; gap: 0 var(--space-5); }
    .links a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    app-review-badge { flex-basis: 100%; }
    @media (min-width: 48rem) { .links { margin-left: auto; } }
  `,
})
export class TreeShell {
  readonly treeId = input.required<string>();
  protected readonly store = inject(FamilyStore);
  private readonly districts = inject(Districts);
  private readonly route = inject(ActivatedRoute);
  /** Who the open page is for, from its route. */
  protected readonly only = toSignal(
    inject(Router).events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.snapshot.firstChild?.data['only'] as Viewer | undefined),
    ),
  );
  protected readonly place = computed(() => {
    const tree = this.store.tree();
    return tree ? [tree.village, tree.block, this.districts.name(tree.districtId)].filter(Boolean).join(', ') : '';
  });

  constructor() {
    effect(() => void this.store.open(Number(this.treeId())));
  }
}
