import { Component, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Notice } from './notice';
import { Issue, SaveFlow } from './save-flow';

@Component({
  selector: 'app-save-problems',
  imports: [Notice, TranslocoPipe],
  template: `
    <app-notice [text]="flow().problem() ? ('problems.' + flow().problem() | transloco) : null" />
    <div role="alert">
      @if (flow().impossible(); as issues) {
        @if (issues.length) {
          <div class="box impossible">
            <p><strong>{{ 'issues.impossibleTitle' | transloco }}</strong></p>
            <ul>
              @for (issue of issues; track $index) {
                <li>{{ 'issues.' + issue.code | transloco }} {{ names(issue) }}</li>
              }
            </ul>
          </div>
        }
      }
      @if (flow().unlikely(); as issues) {
        @if (issues.length) {
          <div class="box unlikely">
            <p><strong>{{ 'issues.unlikelyTitle' | transloco }}</strong></p>
            <ul>
              @for (issue of issues; track $index) {
                <li>{{ 'issues.' + issue.code | transloco }} {{ names(issue) }}</li>
              }
            </ul>
            <p>{{ 'issues.unlikelyText' | transloco }}</p>
            <button type="button" class="button button--plain" (click)="flow().saveAnyway()">{{ 'issues.saveAnyway' | transloco }}</button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host:not(:has(.box, p)) { position: absolute; }
    .box { display: grid; gap: var(--space-3); justify-items: start; padding: var(--space-4); border-radius: var(--radius); border: 1.5px solid; background: var(--paper); }
    .impossible { border-color: var(--sindoor); background: var(--sindoor-wash); }
    .unlikely { border-color: var(--kajal); border-left: 0.6rem solid var(--haldi); }
    ul { margin: 0; padding-left: 1.2rem; }
  `,
})
export class SaveProblems {
  readonly flow = input.required<SaveFlow>();
  private readonly transloco = inject(TranslocoService);

  protected names(issue: Issue): string {
    const unknown = this.transloco.translate('person.nameNotKnown');
    return issue.people.length ? `(${issue.people.map((person) => person.name ?? unknown).join(', ')})` : '';
  }
}
