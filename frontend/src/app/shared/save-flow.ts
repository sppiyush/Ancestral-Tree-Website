import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { problemCode } from '../core/problem';

export interface Issue {
  code: string;
  people: { id: number; name: string | null }[];
}

/**
 * Saving something the family rules check. Impossible facts are explained. Unlikely ones are
 * shown first and saved only when the user says they are right.
 */
export class SaveFlow {
  readonly busy = signal(false);
  readonly problem = signal<string | null>(null);
  readonly impossible = signal<Issue[]>([]);
  readonly unlikely = signal<Issue[]>([]);
  private accepted: string[] = [];
  private retry: (() => Promise<void>) | null = null;

  async run(form: FormGroup | null, element: EventTarget | null, action: (accepted: string[]) => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    if (form?.invalid) {
      form.markAllAsTouched();
      setTimeout(() => (element as HTMLElement | null)?.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid')?.focus());
      return;
    }
    // The details may have changed, so earlier confirmations no longer count.
    this.accepted = [];
    this.retry = () => action(this.accepted);
    await this.attempt();
  }

  async saveAnyway(): Promise<void> {
    if (!this.busy()) {
      this.accepted = [...this.accepted, ...this.unlikely().map((issue) => issue.code)];
      await this.attempt();
    }
  }

  private async attempt(): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    this.impossible.set([]);
    this.unlikely.set([]);
    try {
      await this.retry?.();
    } catch (error) {
      const body = error instanceof HttpErrorResponse ? error.error : null;
      if (body?.code === 'IMPOSSIBLE') {
        this.impossible.set(body.issues);
      } else if (body?.code === 'NEEDS_CONFIRMATION') {
        this.unlikely.set(body.issues);
      } else {
        this.problem.set(problemCode(error));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
