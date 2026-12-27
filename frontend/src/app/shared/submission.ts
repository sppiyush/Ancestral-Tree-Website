import { signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { problemCode } from '../core/problem';

/** Shared behaviour for forms: stop double sends, show one problem, point at the first mistake. */
export class Submission {
  readonly busy = signal(false);
  readonly problem = signal<string | null>(null);

  async run(form: FormGroup, element: EventTarget | null, action: () => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    if (form.invalid) {
      form.markAllAsTouched();
      setTimeout(() => (element as HTMLElement | null)?.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid')?.focus());
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    try {
      await action();
    } catch (error) {
      this.problem.set(problemCode(error));
    } finally {
      this.busy.set(false);
    }
  }
}
