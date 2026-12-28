import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { AuthService, User } from '../../core/auth';
import { LanguageService } from '../../core/language';
import { Notice } from '../../shared/notice';
import { SaveFlow } from '../../shared/save-flow';
import { dayText } from '../family/family';
import { Districts } from '../trees/districts';

interface Account extends User {
  confirmed: boolean;
  districtIds: number[];
}

interface RemovalRequest {
  id: number;
  contactEmail: string;
  details: string;
  createdAt: string;
  treeId: number | null;
  familyName: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
}

/** Choosing moderators, and answering people who want their details removed. */
@Component({
  selector: 'app-admin-page',
  imports: [Notice, TranslocoPipe],
  template: `
    <h1>{{ 'admin.heading' | transloco }}</h1>
    <section>
      <h2>{{ 'admin.requests' | transloco }}</h2>
      <app-notice [text]="closing.problem() ? ('problems.' + closing.problem() | transloco) : null" />
      @if (requests.error()) {
        <p role="alert">{{ 'common.loadFailed' | transloco }} <button type="button" class="link-button" (click)="requests.reload()">{{ 'common.retry' | transloco }}</button></p>
      } @else if (requests.hasValue()) {
        @if (requests.value().length) {
          <p>{{ 'admin.requestsText' | transloco }}</p>
        }
        <ul>
          @for (request of requests.value(); track request.id) {
            <li>
              <p class="words">{{ request.details }}</p>
              <p>{{ day(request.createdAt) }}, <a [href]="'mailto:' + request.contactEmail">{{ request.contactEmail }}</a></p>
              @if (request.treeId) {
                <p>{{ 'admin.aboutTree' | transloco: { family: request.familyName, id: request.treeId, owner: request.ownerName } }} <a [href]="'mailto:' + request.ownerEmail">{{ request.ownerEmail }}</a></p>
              }
              <div class="actions">
                <button type="button" class="button button--plain" (click)="close(request, 'DONE')">{{ 'admin.done' | transloco }}</button>
                <button type="button" class="link-button" (click)="close(request, 'DECLINED')">{{ 'admin.decline' | transloco }}</button>
              </div>
            </li>
          } @empty {
            <li>{{ 'admin.noRequests' | transloco }}</li>
          }
        </ul>
      }
    </section>

    <section>
      <h2>{{ 'admin.users' | transloco }}</h2>
      <form role="search" (submit)="$event.preventDefault(); search(box.value)">
        <label for="user-search">{{ 'admin.search' | transloco }}</label>
        <div class="row"><input #box id="user-search" type="search" autocomplete="off" /><button class="button button--plain">{{ 'admin.find' | transloco }}</button></div>
      </form>
      @if (accounts.error()) {
        <p role="alert">{{ 'common.loadFailed' | transloco }} <button type="button" class="link-button" (click)="accounts.reload()">{{ 'common.retry' | transloco }}</button></p>
      } @else if (accounts.hasValue()) {
        <p role="status">{{ 'people.count' | transloco: { count: accounts.value().total } }}</p>
        <ul>
          @for (account of accounts.value().users; track account.id) {
            <li>
              <div class="row">
                <div class="who"><strong>{{ account.name }}</strong> <span>{{ account.email }}</span></div>
                <span>{{ 'admin.roles.' + account.role | transloco }}{{ account.confirmed ? '' : ' · ' + ('admin.unconfirmed' | transloco) }}</span>
                @if (account.id !== auth.user()?.id && account.confirmed) {
                  <button type="button" class="link-button" [attr.aria-label]="('relationship.change' | transloco) + ': ' + account.name" [attr.aria-expanded]="editing() === account.id" (click)="edit(account)">{{ 'relationship.change' | transloco }}</button>
                }
              </div>
              @if (account.districtIds.length) {
                <p class="quiet">{{ names(account.districtIds) }}</p>
              }
              @if (editing() === account.id) {
                <fieldset>
                  <legend>{{ 'admin.role' | transloco }}</legend>
                  @for (option of roles; track option) {
                    <label><input type="radio" name="role" [checked]="role() === option" (change)="role.set(option)" />{{ 'admin.roles.' + option | transloco }}</label>
                  }
                </fieldset>
                @if (role() === 'MODERATOR') {
                  <fieldset class="districts">
                    <legend>{{ 'admin.districts' | transloco }}</legend>
                    @for (district of districts.all.hasValue() ? districts.all.value() : []; track district.id) {
                      <label><input type="checkbox" [checked]="chosen().has(district.id)" (change)="toggle(district.id)" />{{ districts.label(district) }}</label>
                    }
                  </fieldset>
                }
                <app-notice [text]="saving.problem() ? ('problems.' + saving.problem() | transloco) : missing() && !chosen().size ? ('admin.districtNeeded' | transloco) : null" />
                <div class="actions">
                  <button type="button" class="button" (click)="save(account)">{{ 'common.save' | transloco }}</button>
                  <button type="button" class="link-button" (click)="editing.set(null)">{{ 'common.cancel' | transloco }}</button>
                </div>
              }
            </li>
          }
        </ul>
        @if (accounts.value().total > 50) {
          <div class="actions">
            <button type="button" class="link-button" [disabled]="page() === 0" (click)="page.set(page() - 1)">{{ 'photos.previous' | transloco }}</button>
            <button type="button" class="link-button" [disabled]="(page() + 1) * 50 >= accounts.value().total" (click)="page.set(page() + 1)">{{ 'photos.next' | transloco }}</button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    :host { display: grid; gap: var(--space-6); max-width: 54rem; }
    section, form { display: grid; gap: var(--space-3); }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: grid; gap: var(--space-3); padding-block: var(--space-3); padding-inline: var(--space-4); border-radius: var(--radius); overflow-wrap: anywhere; }
    li:nth-child(odd) { background: var(--leaf-wash); }
    .words { white-space: pre-line; }
    .quiet, .who span { color: var(--kajal-soft); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-5); }
    .who { flex: 1 1 16rem; min-width: 0; }
    .who span { display: block; }
    form label { font-weight: 600; }
    form input { flex: 1 1 14rem; min-width: 0; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-5); }
    .actions button:disabled { visibility: hidden; }
    fieldset { display: flex; flex-wrap: wrap; gap: 0 var(--space-5); margin: 0; padding: 0; border: 0; min-width: 0; }
    legend { padding: 0; font-weight: 600; }
    .districts { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); }
    fieldset label { display: flex; align-items: center; gap: var(--space-2); min-height: 2.75rem; }
    fieldset input { flex: none; width: 1.3rem; height: 1.3rem; accent-color: var(--kajal); }
  `,
})
export class AdminPage {
  protected readonly auth = inject(AuthService);
  protected readonly districts = inject(Districts);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  protected readonly roles: User['role'][] = ['USER', 'MODERATOR', 'ADMIN'];
  protected readonly query = signal('');
  protected readonly page = signal(0);
  protected readonly requests = httpResource<RemovalRequest[]>(() => '/api/admin/removal-requests');
  protected readonly accounts = httpResource<{ users: Account[]; total: number }>(() => ({
    url: '/api/admin/users',
    params: { query: this.query(), page: this.page() },
  }));
  protected readonly closing = new SaveFlow();
  protected readonly saving = new SaveFlow();
  protected readonly editing = signal<number | null>(null);
  protected readonly role = signal<User['role']>('USER');
  protected readonly chosen = signal<ReadonlySet<number>>(new Set());
  protected readonly missing = signal(false);

  protected day(when: string): string {
    return dayText(when, this.language.current());
  }

  protected names(ids: number[]): string {
    return ids.map((id) => this.districts.name(id)).join(', ');
  }

  protected search(text: string): void {
    this.page.set(0);
    this.editing.set(null);
    this.query.set(text);
  }

  protected edit(account: Account): void {
    this.missing.set(false);
    this.saving.problem.set(null);
    this.role.set(account.role);
    this.chosen.set(new Set(account.districtIds));
    this.editing.update((open) => (open === account.id ? null : account.id));
  }

  protected toggle(id: number): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  protected async save(account: Account): Promise<void> {
    this.missing.set(this.role() === 'MODERATOR' && !this.chosen().size);
    if (this.missing()) {
      return;
    }
    await this.saving.run(null, null, async () => {
      await firstValueFrom(this.http.put(`/api/admin/users/${account.id}`, { role: this.role(), districtIds: [...this.chosen()] }));
      this.editing.set(null);
      this.accounts.reload();
    });
  }

  protected close(request: RemovalRequest, status: 'DONE' | 'DECLINED'): Promise<void> {
    return this.closing.run(null, null, async () => {
      await firstValueFrom(this.http.put(`/api/admin/removal-requests/${request.id}`, { status }));
      this.requests.reload();
    });
  }
}
