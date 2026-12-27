import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Subscription, combineLatest } from 'rxjs';

/** Route titles are translation keys. The title follows the language as well as the page. */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private subscription?: Subscription;

  override updateTitle(state: RouterStateSnapshot): void {
    const key = this.buildTitle(state) ?? 'titles.landing';
    this.subscription?.unsubscribe();
    this.subscription = combineLatest([
      this.transloco.selectTranslate<string>(key),
      this.transloco.selectTranslate<string>('app.name'),
    ]).subscribe(([page, app]) => this.title.setTitle(`${page} · ${app}`));
  }
}
