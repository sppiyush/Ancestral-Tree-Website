import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { Translation, TranslocoLoader, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

export type Language = 'en' | 'hi';
const STORAGE_KEY = 'language';

@Injectable({ providedIn: 'root' })
export class TranslationLoader implements TranslocoLoader {
  async getTranslation(language: string): Promise<Translation> {
    const file = language === 'hi' ? await import('../i18n/hi.json') : await import('../i18n/en.json');
    return file.default as Translation;
  }
}

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  readonly current = signal<Language>('en');

  /** Also loads the words, so that the first thing drawn does not jump when they arrive. */
  async restore(): Promise<void> {
    this.use(this.stored() === 'hi' ? 'hi' : 'en');
    await firstValueFrom(this.transloco.load(this.current())).catch(() => undefined);
  }

  use(language: Language): void {
    this.current.set(language);
    this.document.documentElement.lang = language;
    this.transloco.setActiveLang(language);
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage can be turned off. The choice then lasts until the page closes.
    }
  }

  private stored(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
