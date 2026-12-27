import { Router, UrlTree } from '@angular/router';

/**
 * Where to go after a form: back to the tree with the person chosen if the form was opened
 * there, otherwise to the person's own page.
 */
export function personUrl(router: Router, treeId: string, personId: number | null | undefined, from: string | undefined): UrlTree {
  if (from === 'tree' || !personId) {
    return router.createUrlTree(['/trees', treeId], { queryParams: { person: personId || null } });
  }
  return router.createUrlTree(['/trees', treeId, 'people', personId]);
}
