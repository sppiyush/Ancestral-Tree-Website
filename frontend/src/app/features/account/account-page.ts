import { HttpClient } from '@angular/common/http';
import { DOCUMENT, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { SaveFlow } from '../../shared/save-flow';
import { Submission } from '../../shared/submission';

@Component({
  selector: 'app-account-page',
  imports: [Field, Notice, ReactiveFormsModule, RouterLink, TranslocoPipe],
  template: `
    <h1>{{ 'account.heading' | transloco }}</h1>
    @if (auth.user(); as user) {
      <dl>
        <div><dt>{{ 'fields.name' | transloco }}</dt><dd>{{ user.name }}</dd></div>
        <div><dt>{{ 'fields.email' | transloco }}</dt><dd>{{ user.email }}</dd></div>
      </dl>
    }
    <p><a routerLink="/reset-password">{{ 'account.password' | transloco }}</a></p>
    <section>
      <h2>{{ 'account.privacy' | transloco }}</h2>
      <p>{{ 'account.privacyText' | transloco }}</p>
    </section>
    <section>
      <h2>{{ 'account.export' | transloco }}</h2>
      <p>{{ 'account.exportText' | transloco }}</p>
      <app-notice [text]="exporting.problem() ? ('problems.' + exporting.problem() | transloco) : null" />
      <div><button type="button" class="button button--plain" [attr.aria-disabled]="exporting.busy()" (click)="download()">{{ (exporting.busy() ? 'account.exporting' : 'account.exportButton') | transloco }}</button></div>
    </section>
    <section class="danger">
      <h2>{{ 'account.delete' | transloco }}</h2>
      <p>{{ 'account.deleteText' | transloco }}</p>
      @if (confirming()) {
        <form [formGroup]="form" (ngSubmit)="remove($event)" novalidate>
          <app-field label="account.deleteConfirm" type="password" autocomplete="current-password" [control]="form.controls.password" />
          <app-notice [text]="deletion.problem() ? ('problems.' + deletion.problem() | transloco) : null" />
          <div class="actions">
            <button class="button" [attr.aria-disabled]="deletion.busy()">{{ 'account.deleteButton' | transloco }}</button>
            <button type="button" class="link-button" (click)="confirming.set(false)">{{ 'common.cancel' | transloco }}</button>
          </div>
        </form>
      } @else {
        <div><button type="button" class="button button--plain" (click)="confirming.set(true)">{{ 'account.deleteStart' | transloco }}</button></div>
      }
    </section>
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); max-width: 40rem; }
    section, form { display: grid; gap: var(--space-4); }
    dl { display: grid; gap: var(--space-2); margin: 0; }
    dl div { display: grid; grid-template-columns: minmax(5rem, 9rem) 1fr; gap: var(--space-4); }
    dt { color: var(--kajal-soft); }
    dd { margin: 0; overflow-wrap: anywhere; }
    .danger { padding-top: var(--space-5); border-top: 1.5px solid var(--rule); }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-5); }
  `,
})
export class AccountPage {
  protected readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  protected readonly exporting = new SaveFlow();
  protected readonly deletion = new Submission();
  protected readonly confirming = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({ password: ['', Validators.required] });

  protected download(): Promise<void> {
    return this.exporting.run(null, null, async () => {
      const file = await firstValueFrom(this.http.get('/api/account/export', { responseType: 'blob' }));
      const link = this.document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'bihar-family-tree.zip';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    });
  }

  protected remove(event: Event): Promise<void> {
    return this.deletion.run(this.form, event.target, async () => {
      await firstValueFrom(this.http.post('/api/account/delete', this.form.getRawValue()));
      this.auth.sessionEnded();
      await this.router.navigateByUrl('/');
    });
  }
}
