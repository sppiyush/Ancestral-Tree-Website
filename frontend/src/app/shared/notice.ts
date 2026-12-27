import { Component, input } from '@angular/core';

/** The live region is always in the page, so screen readers announce text when it appears. */
@Component({
  selector: 'app-notice',
  template: `<div [attr.role]="kind() === 'problem' ? 'alert' : 'status'">
    @if (text(); as message) {
      <p [class]="kind()">{{ message }}</p>
    }
  </div>`,
  styles: `
    :host:not(:has(p)) { position: absolute; }
    p { padding: var(--space-3) var(--space-4); border-radius: var(--radius); border: 1.5px solid; }
    .problem { background: var(--sindoor-wash); border-color: var(--sindoor); }
    .success { background: var(--leaf-wash); border-color: var(--leaf); }
  `,
})
export class Notice {
  readonly text = input<string | null>(null);
  readonly kind = input<'problem' | 'success'>('problem');
}
