import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Districts } from '../trees/districts';
import { FamilyStore } from './family-store';

/** Loads one tree for all the pages inside it. */
@Component({
  selector: 'app-tree-shell',
  imports: [RouterLink, RouterOutlet, TranslocoPipe],
  providers: [FamilyStore],
  template: `
    @if (store.tree(); as tree) {
      <div class="tree">
        <p class="name"><a [routerLink]="['/trees', tree.id]">{{ 'tree.title' | transloco: { name: tree.familyName } }}</a></p>
        <p>{{ place() }}</p>
        <a [routerLink]="['/trees', tree.id, 'edit']">{{ 'tree.settings' | transloco }}</a>
      </div>
      <router-outlet />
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
    .tree { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--space-5); padding-bottom: var(--space-3); border-bottom: 4px double var(--kajal); }
    .name { font: 400 1.35rem/1.4 var(--font-display); overflow-wrap: anywhere; }
    .name a { color: inherit; text-decoration: none; }
    .tree > a { display: inline-flex; align-items: center; min-height: 2.75rem; margin-left: auto; }
  `,
})
export class TreeShell {
  readonly treeId = input.required<string>();
  protected readonly store = inject(FamilyStore);
  private readonly districts = inject(Districts);
  protected readonly place = computed(() => {
    const tree = this.store.tree();
    return tree ? [tree.village, tree.block, this.districts.name(tree.districtId)].filter(Boolean).join(', ') : '';
  });

  constructor() {
    effect(() => void this.store.open(Number(this.treeId())));
  }
}
