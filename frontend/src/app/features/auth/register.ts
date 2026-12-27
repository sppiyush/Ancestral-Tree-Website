import { Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { Submission } from '../../shared/submission';
import { AuthPage } from './auth-page';

@Component({
  selector: 'app-register',
  imports: [AuthPage, Field, Notice, ReactiveFormsModule, RouterLink, TranslocoPipe],
  styleUrl: './auth-form.scss',
  template: `
    <app-auth-page heading="register.heading" motif="lotus">
      <p>{{ 'register.intro' | transloco }}</p>
      <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate>
        <app-field label="fields.name" autocomplete="name" [control]="form.controls.name" />
        <app-field label="fields.email" type="email" autocomplete="email" [control]="form.controls.email" />
        <app-field label="fields.password" type="password" autocomplete="new-password" hint="fields.passwordHint" [control]="form.controls.password" />
        <app-notice [text]="submission.problem() ? ('problems.' + submission.problem() | transloco) : null" />
        <button class="button" [attr.aria-disabled]="submission.busy()">{{ 'register.submit' | transloco }}</button>
      </form>
      <p>{{ 'register.haveAccount' | transloco }} <a routerLink="/login">{{ 'nav.login' | transloco }}</a></p>
    </app-auth-page>
  `,
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(128)]],
  });

  protected submit(event: Event): Promise<void> {
    return this.submission.run(this.form, event.target, async () => {
      const { name, email, password } = this.form.getRawValue();
      await this.auth.register(name.trim(), email.trim(), password);
      await this.router.navigateByUrl('/verify-email');
    });
  }
}
