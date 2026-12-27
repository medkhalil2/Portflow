import { Routes } from '@angular/router';
import { UnsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

export const berthsRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./berth-list/berth-list.component').then((m) => m.BerthListComponent),
    title: 'Berths - Port Management',
  },
  {
    path: 'new',
    loadComponent: () => import('./berth-form/berth-form.component').then((m) => m.BerthFormComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'New Berth - Port Management',
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./berth-form/berth-form.component').then((m) => m.BerthFormComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'Edit Berth - Port Management',
  },
  {
    path: ':id',
    loadComponent: () => import('./berth-detail/berth-detail.component').then((m) => m.BerthDetailComponent),
    title: 'Berth Details - Port Management',
  },
];
