import { Routes } from '@angular/router';
import { UnsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

export const vesselsRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./vessel-list/vessel-list.component').then((m) => m.VesselListComponent),
    title: 'Vessels - Port Management',
  },
  {
    path: 'new',
    loadComponent: () => import('./vessel-form/vessel-form.component').then((m) => m.VesselFormComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'New Vessel - Port Management',
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./vessel-form/vessel-form.component').then((m) => m.VesselFormComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'Edit Vessel - Port Management',
  },
  {
    path: ':id',
    loadComponent: () => import('./vessel-detail/vessel-detail.component').then((m) => m.VesselDetailComponent),
    title: 'Vessel Details - Port Management',
  },
];
