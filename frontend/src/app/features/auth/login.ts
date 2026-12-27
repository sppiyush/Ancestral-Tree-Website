import { Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';
import { problemCode } from '../../core/problem';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { Submission } from '../../shared/submission';
import { AuthPage } from './auth-page';

@Component({
  selector: 'app-login',
  imports: [AuthPage, Field, Notice, ReactiveFormsModule, RouterLink, TranslocoPipe],
  styleUrl: './auth-form.scss',
  template: `
    <app-auth-page heading="login.heading" motif="fish">
      <app-notice kind="success" [text]="query.has('reset') ? ('login.resetDone' | transloco) : null" />
      <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate>
        <app-field label="fields.email" type="email" autocomplete="username" [control]="form.controls.email" />
        <app-field label="fields.password" type="password" autocomplete="current-password" [control]="form.controls.password" />
        <app-notice [text]="submission.problem() ? ('problems.' + submission.problem() | transloco) : null" />
        <button class="button" [attr.aria-disabled]="submission.busy()">{{ 'login.submit' | transloco }}</button>
      </form>
      <p><a routerLink="/reset-password">{{ 'login.forgot' | transloco }}</a></p>
      <p>{{ 'login.noAccount' | transloco }} <a routerLink="/register">{{ 'login.create' | transloco }}</a></p>
    </app-auth-page>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly submission = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected submit(event: Event): Promise<void> {
    return this.submission.run(this.form, event.target, async () => {
      const email = this.form.controls.email.value.trim();
      const password = this.form.controls.password.value;
      try {
        await this.auth.login(email, password);
      } catch (error) {
        if (problemCode(error) !== 'EMAIL_NOT_VERIFIED') {
          throw error;
        }
        await this.auth.resendCode(email);
        this.auth.pending.set({ email, password });
        await this.router.navigateByUrl('/verify-email');
        return;
      }
      await this.router.navigateByUrl(this.query.get('next') ?? '/trees');
    });
  }
}
