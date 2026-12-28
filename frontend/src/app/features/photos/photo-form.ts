import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Choice, Option } from '../../shared/choice';
import { Field } from '../../shared/field';
import { SaveFlow } from '../../shared/save-flow';
import { SaveProblems } from '../../shared/save-problems';
import { DateField, dateForm, readDate } from '../family/date-field';
import { FamilyStore } from '../family/family-store';
import { personUrl } from '../family/person-url';
import { LIFE_STAGES, LifeStage, Photo, PhotoDetails, photoUrl } from './photo';

const MAX_BYTES = 5 * 1024 * 1024;

/** Adds a photo, or changes what is recorded about one. */
@Component({
  selector: 'app-photo-form',
  imports: [Choice, DateField, Field, ReactiveFormsModule, RouterLink, SaveProblems, TranslocoPipe],
  styleUrl: '../family/forms.scss',
  template: `
    @if (person(); as person) {
      @if (failed()) {
        <h1>{{ 'photos.missing' | transloco }}</h1>
        <p><a [routerLink]="back()">{{ 'photos.back' | transloco }}</a></p>
      } @else if (ready()) {
        <h1>{{ (original ? 'photos.editHeading' : 'photos.addHeading') | transloco: { name: store.name(person) } }}</h1>
        <form (submit)="save($event)" novalidate>
          @if (picture(); as source) {
            <img [src]="source" [alt]="'photos.preview' | transloco" />
          }
          @if (!original) {
            <div class="file">
              <input #chooser class="visually-hidden" type="file" id="photo-file" accept="image/jpeg,image/png" aria-describedby="photo-file-help" [attr.aria-invalid]="fileProblem() ? true : null" (change)="choose($event)" />
              <label class="button button--plain" for="photo-file">{{ (file() ? 'photos.chooseAnother' : 'photos.choose') | transloco }}</label>
              <p id="photo-file-help" [class.problem]="fileProblem()" aria-live="polite">{{ (fileProblem() ?? 'photos.fileHint') | transloco }}</p>
            </div>
          }
          <app-date-field label="photos.taken" [form]="form.controls.taken" />
          <app-choice label="photos.stage" [control]="form.controls.lifeStage" [options]="stages" />
          <app-field label="photos.caption" type="multiline" hint="photos.captionHint" [control]="form.controls.caption" />
          <div class="checks">
            <label><input type="checkbox" [formControl]="form.controls.profile" />{{ 'photos.profile' | transloco }}</label>
          </div>
          <app-save-problems [flow]="flow" />
          <div class="actions">
            <button class="button" [attr.aria-disabled]="flow.busy()">{{ (flow.busy() ? 'photos.saving' : original ? 'common.save' : 'photos.submit') | transloco }}</button>
            <a [routerLink]="back()">{{ 'common.cancel' | transloco }}</a>
          </div>
        </form>
        @if (original) {
          <section>
            @if (deleting()) {
              <p role="status">{{ 'photos.deleteWarning' | transloco }}</p>
              <div class="actions">
                <button type="button" class="button button--plain" (click)="remove()">{{ 'deletePerson.submit' | transloco }}</button>
                <button type="button" class="link-button" (click)="deleting.set(false)">{{ 'photos.keep' | transloco }}</button>
              </div>
            } @else {
              <button type="button" class="link-button" (click)="deleting.set(true)">{{ 'photos.delete' | transloco }}</button>
            }
          </section>
        }
      }
    } @else {
      <h1>{{ 'person.missing' | transloco }}</h1>
      <p><a [routerLink]="['/trees', treeId()]">{{ 'person.backToAll' | transloco }}</a></p>
    }
  `,
  styles: `
    img { justify-self: start; max-width: 100%; max-height: 22rem; padding: 4px; border: 1.5px solid var(--kajal); border-radius: var(--radius); background: var(--paper); }
    .file { display: grid; gap: var(--space-2); justify-items: start; }
    .file p { color: var(--kajal-soft); }
    .file .problem { color: var(--sindoor-deep); font-weight: 600; }
    input:focus-visible + label { outline: 3px solid var(--leaf); outline-offset: 2px; }
    section { display: grid; gap: var(--space-3); justify-items: start; padding: var(--space-4); border-radius: var(--radius); background: var(--sindoor-wash); }
  `,
})
export class PhotoForm implements OnInit {
  readonly treeId = input.required<string>();
  readonly personId = input.required<string>();
  /** Missing when adding. */
  readonly photoId = input<string>();
  readonly from = input<string>();
  protected readonly store = inject(FamilyStore);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly forms = inject(NonNullableFormBuilder);
  private readonly chooser = viewChild<ElementRef<HTMLInputElement>>('chooser');

  protected readonly flow = new SaveFlow();
  protected readonly person = computed(() => this.store.index().person(Number(this.personId())));
  protected readonly back = computed(() => personUrl(this.router, this.treeId(), Number(this.personId()), this.from()));
  protected readonly stages: Option[] = [
    ...LIFE_STAGES.map((value) => ({ value, label: `photos.stages.${value}` })),
    { value: '', label: 'photos.stageUnknown' },
  ];
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  protected readonly deleting = signal(false);
  protected readonly file = signal<File | null>(null);
  protected readonly picture = signal<string | null>(null);
  protected readonly fileProblem = signal<string | null>(null);
  protected original?: Photo;
  protected form!: ReturnType<PhotoForm['build']>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.releasePreview());
  }

  async ngOnInit(): Promise<void> {
    const id = Number(this.photoId());
    if (this.photoId()) {
      try {
        const photos = await firstValueFrom(this.http.get<Photo[]>(`/api/people/${this.personId()}/photos`));
        this.original = photos.find((photo) => photo.id === id);
      } catch {
        this.original = undefined;
      }
      this.failed.set(!this.original);
      this.picture.set(this.original ? photoUrl(id, 'thumb') : null);
    }
    this.form = this.build(this.original);
    this.ready.set(true);
  }

  private build(photo?: Photo) {
    return this.forms.group({
      taken: dateForm(this.forms, photo?.taken),
      lifeStage: this.forms.control<string>(photo?.lifeStage ?? ''),
      caption: this.forms.control(photo?.caption ?? '', Validators.maxLength(500)),
      // The first photo of someone is most likely the one to show on their card.
      profile: photo?.profile ?? this.person()?.photoId === null,
    });
  }

  protected choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return; // the chooser was closed without choosing, so keep the earlier photo
    }
    this.releasePreview();
    const problem = !['image/jpeg', 'image/png'].includes(file.type) ? 'PHOTO_WRONG_TYPE' : file.size > MAX_BYTES ? 'PHOTO_TOO_LARGE' : null;
    this.fileProblem.set(problem && `problems.${problem}`);
    this.file.set(problem ? null : file);
    this.picture.set(problem ? null : URL.createObjectURL(file));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.original && !this.file()) {
      this.fileProblem.update((problem) => problem ?? 'photos.fileNeeded');
      this.chooser()?.nativeElement.focus();
      return;
    }
    await this.flow.run(this.form, event.target, async () => {
      const { lifeStage, caption, profile } = this.form.getRawValue();
      const details: PhotoDetails = {
        caption: caption.trim() || null,
        taken: readDate(this.form.controls.taken),
        lifeStage: (lifeStage || null) as LifeStage | null,
        profile,
      };
      await (this.original
        ? this.store.updatePhoto(this.original, details)
        : this.store.addPhoto(Number(this.personId()), this.file()!, details));
      await this.router.navigateByUrl(this.back());
    });
  }

  protected remove(): Promise<void> {
    return this.flow.run(null, null, async () => {
      await this.store.deletePhoto(this.original!.id);
      await this.router.navigateByUrl(this.back());
    });
  }

  private releasePreview(): void {
    if (this.picture()?.startsWith('blob:')) {
      URL.revokeObjectURL(this.picture()!);
    }
  }
}
