import { httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { PartialDate, Person, dateText } from '../family/family';
import { FamilyStore } from '../family/family-store';
import { Photo, lifeInPhotos, photoUrl } from './photo';

/** A person's photos in date order between their birth and their death. */
@Component({
  selector: 'app-life-photos',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <h2>{{ 'photos.heading' | transloco }}</h2>
    @if (photos.error()) {
      <p>{{ 'common.loadFailed' | transloco }} <button type="button" class="link-button" (click)="photos.reload()">{{ 'common.retry' | transloco }}</button></p>
    } @else if (photos.hasValue()) {
      @if (life().moments.length && all().length) {
        <ol [class.lined]="life().moments.length > 1">
          @for (moment of life().moments; track $index) {
            @if (moment.kind === 'photo') {
              <li class="photo">
                <span class="when">{{ date(moment.photo.taken) }}</span>
                <button type="button" [attr.aria-label]="label(moment.photo)" (click)="open(moment.photo)">
                  <img [src]="url(moment.photo.id, 'thumb')" [width]="moment.photo.width" [height]="moment.photo.height" alt="" loading="lazy" />
                </button>
                @if (moment.photo.lifeStage || moment.photo.caption) {
                  <span class="caption">{{ moment.photo.caption ?? ('photos.stages.' + moment.photo.lifeStage | transloco) }}</span>
                }
              </li>
            } @else {
              <li class="end"><span class="when">{{ 'photos.' + moment.kind | transloco: { date: date(moment.date) } }}</span></li>
            }
          }
        </ol>
      }
      @if (life().undated.length) {
        <h3>{{ 'photos.undated' | transloco }}</h3>
        <ul>
          @for (photo of life().undated; track photo.id) {
            <li class="photo">
              <button type="button" [attr.aria-label]="label(photo)" (click)="open(photo)">
                <img [src]="url(photo.id, 'thumb')" [width]="photo.width" [height]="photo.height" alt="" loading="lazy" />
              </button>
              @if (photo.lifeStage || photo.caption) {
                <span class="caption">{{ photo.caption ?? ('photos.stages.' + photo.lifeStage | transloco) }}</span>
              }
            </li>
          }
        </ul>
      }
      @if (!all().length) {
        <p>{{ 'photos.none' | transloco }}</p>
      }
    }
    @if (store.mine()) {
      <p><a class="button button--plain" [routerLink]="link('new')" [queryParams]="{ from: from() }">{{ 'photos.add' | transloco }}</a></p>
    }

    <dialog #viewer [attr.aria-label]="'photos.viewer' | transloco: { name: store.name(person()) }" (close)="shown.set(null)" (click)="closeOnBackdrop($event)" (keydown.arrowLeft)="step(-1)" (keydown.arrowRight)="step(1)">
      @if (shown(); as photo) {
        <div class="viewer">
          <div class="viewer-bar">
            @if (store.mine()) {
              <a [routerLink]="link(photo.id)" [queryParams]="{ from: from() }">{{ 'photos.edit' | transloco }}</a>
            }
            <button type="button" class="link-button" (click)="viewer.close()">{{ 'treeView.close' | transloco }}</button>
          </div>
          <img [src]="url(photo.id, 'full')" [width]="photo.width" [height]="photo.height" [alt]="label(photo)" />
          <div class="about" aria-live="polite">
            @if (photo.caption) {
              <p>{{ photo.caption }}</p>
            }
            @if (date(photo.taken); as when) {
              <p class="when">{{ when }}</p>
            }
            @if (photo.lifeStage) {
              <p class="when">{{ 'photos.stages.' + photo.lifeStage | transloco }}</p>
            }
          </div>
          @if (all().length > 1) {
            <div class="viewer-bar">
              <button type="button" class="link-button" [disabled]="position() === 0" (click)="step(-1)">{{ 'photos.previous' | transloco }}</button>
              <span>{{ 'photos.position' | transloco: { number: position() + 1, count: all().length } }}</span>
              <button type="button" class="link-button" [disabled]="position() === all().length - 1" (click)="step(1)">{{ 'photos.next' | transloco }}</button>
            </div>
          }
        </div>
      }
    </dialog>
  `,
  styles: `
    :host { display: grid; gap: var(--space-3); min-width: 0; }
    h3 { margin-top: var(--space-3); font: 600 1.0625rem/1.4 var(--font-body); }
    ol, ul { display: grid; gap: var(--space-5); margin: 0; padding: 0; list-style: none; }
    ul { grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); }
    /* The same double line that joins people in the tree runs through a life. */
    .lined { position: relative; padding-left: var(--space-6); }
    .lined::before { content: ''; position: absolute; left: 0.4rem; top: 0.8rem; bottom: 0.8rem; width: 7px; border: solid var(--kajal); border-width: 0 1.5px; }
    .lined li { position: relative; }
    .lined li::before { content: ''; position: absolute; left: calc(0.4rem + 3.5px - var(--space-6)); top: 0.85rem; width: 0.8rem; height: 0.8rem; border: 1.5px solid var(--kajal); border-radius: 50%; background: var(--paper); transform: translate(-50%, -50%); }
    .lined .end::before { background: var(--kajal); }
    .photo { display: grid; gap: var(--space-2); justify-items: start; align-content: start; min-width: 0; }
    .when { color: var(--kajal-soft); }
    .end .when { color: var(--kajal); font-weight: 600; }
    .caption { max-width: 100%; overflow-wrap: anywhere; line-height: 1.45; }
    .photo button { display: block; max-width: 100%; padding: 4px; border: 1.5px solid var(--kajal); border-radius: var(--radius); background: var(--paper); cursor: zoom-in; }
    .photo button:hover { background: var(--rice); }
    .photo img { display: block; width: auto; height: auto; max-width: 100%; max-height: 11.5rem; }
    dialog { width: fit-content; max-width: min(60rem, calc(100vw - 1rem)); max-height: calc(100dvh - 1rem); margin: auto; padding: 0; border: 4px double var(--kajal); border-radius: var(--radius); background: var(--paper); color: inherit; }
    dialog::backdrop { background: rgb(0 0 0 / 0.7); }
    .viewer { display: grid; gap: var(--space-2); padding: var(--space-2) var(--space-4) var(--space-3); }
    .viewer img { display: block; justify-self: center; width: auto; height: auto; max-width: 100%; max-height: calc(100dvh - 14rem); }
    .viewer-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); min-height: 2.75rem; }
    .viewer-bar button:last-child { margin-left: auto; }
    .viewer-bar a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    .viewer-bar button:disabled { visibility: hidden; }
    .about { max-width: 40rem; max-height: 6rem; overflow-y: auto; overflow-wrap: anywhere; }
  `,
})
export class LifePhotos {
  readonly treeId = input.required<string>();
  readonly person = input.required<Person>();
  readonly from = input<string>();
  protected readonly store = inject(FamilyStore);
  private readonly language = inject(LanguageService);
  private readonly viewer = viewChild.required<ElementRef<HTMLDialogElement>>('viewer');
  protected readonly shown = signal<Photo | null>(null);
  protected readonly url = photoUrl;

  private readonly personId = computed(() => this.person().id);
  protected readonly photos = httpResource<Photo[]>(() => `/api/people/${this.personId()}/photos`);
  protected readonly life = computed(() => lifeInPhotos(this.photos.hasValue() ? this.photos.value() : [], this.person().details));
  /** In the order they appear on the page. */
  protected readonly all = computed(() => [
    ...this.life().moments.flatMap((moment) => (moment.kind === 'photo' ? [moment.photo] : [])),
    ...this.life().undated,
  ]);
  protected readonly position = computed(() => this.all().findIndex((photo) => photo.id === this.shown()?.id));

  protected open(photo: Photo): void {
    this.shown.set(photo);
    this.viewer().nativeElement.showModal();
  }

  protected step(by: number): void {
    this.shown.update((photo) => this.all()[this.position() + by] ?? photo);
  }

  protected closeOnBackdrop(event: Event): void {
    if (event.target === this.viewer().nativeElement) {
      this.viewer().nativeElement.close();
    }
  }

  protected link(page: string | number) {
    return ['/trees', this.treeId(), 'people', this.person().id, 'photos', page];
  }

  protected date(date: PartialDate): string | null {
    return dateText(date, this.language.current());
  }

  /** What the photo is, for someone who cannot see it. */
  protected label(photo: Photo): string {
    return [this.store.name(this.person()), photo.caption, this.date(photo.taken)].filter(Boolean).join(', ');
  }
}
