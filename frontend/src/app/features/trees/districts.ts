import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { LanguageService } from '../../core/language';

export interface District {
  id: number;
  slug: string;
  nameEn: string;
  nameHi: string;
}

@Injectable({ providedIn: 'root' })
export class Districts {
  private readonly language = inject(LanguageService);
  readonly all = httpResource<District[]>(() => '/api/districts');

  label(district: District): string {
    return this.language.current() === 'hi' ? district.nameHi : district.nameEn;
  }

  name(id: number): string {
    const district = this.all.hasValue() ? this.all.value().find((candidate) => candidate.id === id) : undefined;
    return district ? this.label(district) : '';
  }
}
