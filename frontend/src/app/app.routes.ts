import { Routes } from '@angular/router';
import { signedIn, signedOut } from './core/auth';
import { Landing } from './features/landing/landing';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Landing, title: 'titles.landing' },
  {
    path: 'register',
    canActivate: [signedOut],
    title: 'titles.register',
    loadComponent: () => import('./features/auth/register').then((m) => m.Register),
  },
  {
    path: 'verify-email',
    canActivate: [signedOut],
    title: 'titles.verify',
    loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmail),
  },
  {
    path: 'login',
    canActivate: [signedOut],
    title: 'titles.login',
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: 'reset-password',
    title: 'titles.reset',
    loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'trees',
    canActivate: [signedIn],
    title: 'titles.trees',
    loadComponent: () => import('./features/trees/my-trees').then((m) => m.MyTrees),
  },
  {
    path: 'trees/new',
    canActivate: [signedIn],
    title: 'titles.newTree',
    loadComponent: () => import('./features/trees/tree-form').then((m) => m.TreeForm),
  },
  {
    path: 'trees/:treeId',
    canActivate: [signedIn],
    title: 'titles.tree',
    loadComponent: () => import('./features/family/tree-shell').then((m) => m.TreeShell),
    children: [
      { path: '', loadComponent: () => import('./features/tree/tree-page').then((m) => m.TreePage) },
      { path: 'edit', loadComponent: () => import('./features/trees/tree-form').then((m) => m.TreeForm) },
      { path: 'people/new', loadComponent: () => import('./features/family/add-person').then((m) => m.AddPerson) },
      { path: 'people/:personId', loadComponent: () => import('./features/family/person-page').then((m) => m.PersonPage) },
      { path: 'people/:personId/edit', loadComponent: () => import('./features/family/edit-person').then((m) => m.EditPerson) },
      { path: 'people/:personId/photos/new', loadComponent: () => import('./features/photos/photo-form').then((m) => m.PhotoForm) },
      { path: 'people/:personId/photos/:photoId', loadComponent: () => import('./features/photos/photo-form').then((m) => m.PhotoForm) },
      { path: 'people/:personId/connect', loadComponent: () => import('./features/family/connect-person').then((m) => m.ConnectPerson) },
      { path: 'people/:personId/delete', loadComponent: () => import('./features/family/delete-person').then((m) => m.DeletePerson) },
    ],
  },
  {
    path: '**',
    title: 'titles.notFound',
    loadComponent: () => import('./features/not-found').then((m) => m.NotFound),
  },
];
