import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';
import { Tree } from '../family/family';
import { Districts } from './districts';

@Component({
  selector: 'app-my-trees',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <h1>{{ 'trees.greeting' | transloco: { name: auth.user()?.name } }}</h1>
    @if (trees.error()) {
      <p role="alert">{{ 'common.loadFailed' | transloco }}
        <button type="button" class="link-button" (click)="trees.reload()">{{ 'common.retry' | transloco }}</button>
      </p>
    } @else if (trees.hasValue()) {
      @if (trees.value().length) {
        <ul>
          @for (tree of trees.value(); track tree.id) {
            <li>
              <a [routerLink]="['/trees', tree.id]">{{ 'tree.title' | transloco: { name: tree.familyName } }}</a>
              <span>{{ place(tree) }}</span>
              <span>{{ 'people.count' | transloco: { count: tree.people } }}</span>
              <span>{{ 'tree.status.' + tree.status | transloco }}</span>
            </li>
          }
        </ul>
        <p><a class="button button--plain" routerLink="/trees/new">{{ 'trees.another' | transloco }}</a></p>
      } @else {
        <p>{{ 'trees.empty' | transloco }}</p>
        <p><a class="button" routerLink="/trees/new">{{ 'trees.create' | transloco }}</a></p>
      }
    } @else {
      <p role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); }
    h1, a { overflow-wrap: anywhere; }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: grid; gap: 0 var(--space-5); padding-block: var(--space-4); padding-inline: var(--space-4); border-radius: var(--radius); }
    li:nth-child(odd) { background: var(--leaf-wash); }
    li a { font: 400 1.4rem/1.4 var(--font-display); }
    li span { color: var(--kajal-soft); }
    @media (min-width: 48rem) { li { grid-template-columns: 1.6fr 1.6fr 0.7fr 0.7fr; align-items: baseline; } }
  `,
})
export class MyTrees {
  protected readonly auth = inject(AuthService);
  private readonly districts = inject(Districts);
  protected readonly trees = httpResource<Tree[]>(() => '/api/trees');

  protected place(tree: Tree): string {
    return [tree.village, this.districts.name(tree.districtId)].filter(Boolean).join(', ');
  }
}
