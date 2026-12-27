import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Observable, firstValueFrom } from 'rxjs';
import { LanguageService } from '../../core/language';
import { Photo, PhotoDetails } from '../photos/photo';
import {
  FamilyIndex,
  Graph,
  ParentLink,
  ParentType,
  Partnership,
  PartnershipDetails,
  Person,
  PersonDetails,
  Relation,
  Tree,
  nameOf,
} from './family';

export interface DeletionImpact {
  parents: { id: number; name: string | null }[];
  partners: { id: number; name: string | null }[];
  children: { id: number; name: string | null }[];
  photos: number;
  splitsFamily: boolean;
}

/** The type is left out next to a living person. Pages then show an ordinary link and say nothing more. */
type ServerGraph = Omit<Graph, 'parentLinks'> & { parentLinks: (Omit<ParentLink, 'type'> & { type: ParentType | null })[] };

/** The tree being viewed. Each change saves, then loads the family again so every page agrees. */
@Injectable()
export class FamilyStore {
  private readonly http = inject(HttpClient);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private treeId = 0;

  readonly tree = signal<Tree | null>(null);
  readonly graph = signal<Graph>({ people: [], partnerships: [], parentLinks: [] });
  /** Only owners change a tree. The server checks this too. */
  readonly mine = computed(() => this.tree()?.viewer === 'OWNER');
  readonly index = computed(() => new FamilyIndex(this.graph()));
  /** People whose descendants are hidden in the drawing. */
  readonly collapsed = signal<ReadonlySet<number>>(new Set());
  readonly failure = signal<'missing' | 'error' | null>(null);

  async open(treeId: number): Promise<void> {
    this.treeId = treeId;
    this.collapsed.set(new Set());
    this.tree.set(null);
    await this.refresh();
  }

  async refresh(): Promise<void> {
    this.failure.set(null);
    try {
      const [tree, graph] = await Promise.all([
        firstValueFrom(this.http.get<Tree>(`/api/trees/${this.treeId}`)),
        firstValueFrom(this.http.get<ServerGraph>(`/api/trees/${this.treeId}/graph`)),
      ]);
      this.graph.set({ ...graph, parentLinks: graph.parentLinks.map((link) => ({ ...link, type: link.type ?? 'BIOLOGICAL' })) });
      this.tree.set(tree);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.tree.set(null);
      this.failure.set(status === 404 || status === 400 ? 'missing' : 'error');
    }
  }

  /** The words shown for a person everywhere, in the reader's language. */
  name(person: Person | null | undefined): string {
    if (person?.hidden) {
      return this.transloco.translate('person.lifeStatuses.LIVING', {}, this.language.current());
    }
    const name = person ? nameOf(person.details, this.language.current()) : null;
    return name ?? this.transloco.translate('person.nameNotKnown', {}, this.language.current());
  }

  addPerson(details: PersonDetails, relation: Relation | null, acceptedWarnings: string[]): Promise<Person> {
    return this.save(this.http.post<Person>(`/api/trees/${this.treeId}/people`, { details, relation, acceptedWarnings }));
  }

  updatePerson(person: Person, details: PersonDetails, acceptedWarnings: string[], removePhotos = false): Promise<Person> {
    const body = { version: person.version, details, acceptedWarnings, removePhotos };
    return this.save(this.http.put<Person>(`/api/people/${person.id}`, body));
  }

  deletionImpact(id: number): Promise<DeletionImpact> {
    return firstValueFrom(this.http.get<DeletionImpact>(`/api/people/${id}/deletion-impact`));
  }

  deletePerson(person: Person): Promise<unknown> {
    return this.save(this.http.delete(`/api/people/${person.id}`, { params: { version: person.version } }));
  }

  addPartnership(partner1Id: number, partner2Id: number, acceptedWarnings: string[]): Promise<Partnership> {
    return this.save(
      this.http.post<Partnership>(`/api/trees/${this.treeId}/partnerships`, { partner1Id, partner2Id, acceptedWarnings }),
    );
  }

  updatePartnership(partnership: Partnership, details: PartnershipDetails, acceptedWarnings: string[]): Promise<Partnership> {
    const body = { version: partnership.version, details, acceptedWarnings };
    return this.save(this.http.put<Partnership>(`/api/partnerships/${partnership.id}`, body));
  }

  deletePartnership(id: number): Promise<unknown> {
    return this.save(this.http.delete(`/api/partnerships/${id}`));
  }

  addParentLink(parentId: number, childId: number, type: ParentType, acceptedWarnings: string[]): Promise<ParentLink> {
    const body = { parentId, childId, type, acceptedWarnings };
    return this.save(this.http.post<ParentLink>(`/api/trees/${this.treeId}/parent-links`, body));
  }

  updateParentLink(id: number, type: ParentType, acceptedWarnings: string[]): Promise<ParentLink> {
    return this.save(this.http.put<ParentLink>(`/api/parent-links/${id}`, { type, acceptedWarnings }));
  }

  deleteParentLink(id: number): Promise<unknown> {
    return this.save(this.http.delete(`/api/parent-links/${id}`));
  }

  addPhoto(personId: number, file: File, details: PhotoDetails): Promise<Photo> {
    const body = new FormData();
    body.append('file', file);
    body.append('details', new Blob([JSON.stringify(details)], { type: 'application/json' }));
    return this.save(this.http.post<Photo>(`/api/people/${personId}/photos`, body));
  }

  updatePhoto(photo: Photo, details: PhotoDetails): Promise<Photo> {
    return this.save(this.http.put<Photo>(`/api/photos/${photo.id}`, { version: photo.version, details }));
  }

  deletePhoto(id: number): Promise<unknown> {
    return this.save(this.http.delete(`/api/photos/${id}`));
  }

  private async save<T>(request: Observable<T>): Promise<T> {
    const result = await firstValueFrom(request);
    await this.refresh();
    return result;
  }
}
