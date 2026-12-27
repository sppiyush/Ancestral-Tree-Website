import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';

/** Phase 1 only shows that login works. Phase 2 adds the list of trees and "create". */
@Component({
  selector: 'app-my-trees',
  imports: [TranslocoPipe],
  template: `
    <h1>{{ 'trees.greeting' | transloco: { name: auth.user()?.name } }}</h1>
    <p>{{ 'trees.empty' | transloco }}</p>
    <p>{{ 'trees.notReady' | transloco }}</p>
  `,
  styles: `:host { display: grid; gap: var(--space-4); max-width: 38rem; } h1 { overflow-wrap: anywhere; }`,
})
export class MyTrees {
  protected readonly auth = inject(AuthService);
}
