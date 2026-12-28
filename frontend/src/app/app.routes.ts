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
    path: 'families',
    title: 'titles.find',
    loadComponent: () => import('./features/trees/find-families').then((m) => m.FindFamilies),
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
    // Public trees need no account. The API decides who sees what.
    path: 'trees/:treeId',
    title: 'titles.tree',
    loadComponent: () => import('./features/family/tree-shell').then((m) => m.TreeShell),
    children: [
      { path: '', loadComponent: () => import('./features/tree/tree-page').then((m) => m.TreePage) },
      { path: 'edit', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/trees/tree-form').then((m) => m.TreeForm) },
      { path: 'share', canActivate: [signedIn], data: { only: 'OWNER' }, title: 'titles.share', loadComponent: () => import('./features/review/sharing-page').then((m) => m.SharingPage) },
      { path: 'review', canActivate: [signedIn], data: { only: 'MODERATOR' }, title: 'titles.review', loadComponent: () => import('./features/review/review-page').then((m) => m.ReviewPage) },
      { path: 'people/new', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/family/add-person').then((m) => m.AddPerson) },
      { path: 'people/:personId', loadComponent: () => import('./features/family/person-page').then((m) => m.PersonPage) },
      { path: 'people/:personId/edit', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/family/edit-person').then((m) => m.EditPerson) },
      { path: 'people/:personId/photos/new', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/photos/photo-form').then((m) => m.PhotoForm) },
      { path: 'people/:personId/photos/:photoId', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/photos/photo-form').then((m) => m.PhotoForm) },
      { path: 'people/:personId/connect', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/family/connect-person').then((m) => m.ConnectPerson) },
      { path: 'people/:personId/delete', canActivate: [signedIn], data: { only: 'OWNER' }, loadComponent: () => import('./features/family/delete-person').then((m) => m.DeletePerson) },
    ],
  },
  {
    path: 'moderation',
    canActivate: [signedIn],
    title: 'titles.moderation',
    loadComponent: () => import('./features/review/moderation-queue').then((m) => m.ModerationQueue),
  },
  {
    path: 'admin',
    canActivate: [signedIn],
    title: 'titles.admin',
    loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
  },
  {
    path: 'account',
    canActivate: [signedIn],
    title: 'titles.account',
    loadComponent: () => import('./features/account/account-page').then((m) => m.AccountPage),
  },
  {
    path: 'removal-request',
    title: 'titles.removal',
    loadComponent: () => import('./features/account/removal-request').then((m) => m.RemovalRequest),
  },
  {
    path: '**',
    title: 'titles.notFound',
    loadComponent: () => import('./features/not-found').then((m) => m.NotFound),
  },
];
