import { Routes } from '@angular/router';
import { UnsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

export const vesselCallsRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./vessel-call-list/vessel-call-list.component').then((m) => m.VesselCallListComponent),
    title: 'Vessel Calls - Port Management',
  },
  {
    path: 'new',
    loadComponent: () => import('./vessel-call-form/vessel-call-form.component').then((m) => m.VesselCallFormComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'New Vessel Call - Port Management',
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./vessel-call-form/vessel-call-form.component').then((m) => m.VesselCallFormComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'Edit Vessel Call - Port Management',
  },
  // Listed before the bare `:id` route to keep the more specific path first.
  {
    path: ':id/assign',
    loadComponent: () => import('./vessel-call-assign/vessel-call-assign.component').then((m) => m.VesselCallAssignComponent),
    canDeactivate: [UnsavedChangesGuard],
    title: 'Assign Berth - Port Management',
  },
  {
    path: ':id',
    loadComponent: () => import('./vessel-call-detail/vessel-call-detail.component').then((m) => m.VesselCallDetailComponent),
    title: 'Vessel Call Details - Port Management',
  },
];
