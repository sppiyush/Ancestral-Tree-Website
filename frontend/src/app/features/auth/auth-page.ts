import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Motif, MotifName } from '../../shared/motif';

/** Frame for the account pages: one narrow column, with a single motif above the heading. */
@Component({
  selector: 'app-auth-page',
  imports: [Motif, TranslocoPipe],
  template: `
    <svg viewBox="0 0 64 64" aria-hidden="true"><g [app-motif]="motif()" /></svg>
    <h1>{{ heading() | transloco }}</h1>
    <ng-content />
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); width: 100%; max-width: 27rem; margin-inline: auto; }
    svg { width: 4.5rem; height: 4.5rem; }
    h1 { margin-top: calc(-1 * var(--space-3)); }
  `,
})
export class AuthPage {
  readonly heading = input.required<string>();
  readonly motif = input.required<MotifName>();
}
