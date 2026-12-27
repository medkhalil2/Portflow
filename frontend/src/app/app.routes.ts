import { Routes } from '@angular/router';
import { AuthGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { RoleGuard } from './core/guards/role.guard';
import { UserRole } from '@port-management/shared';
import { UnsavedChangesGuard } from './core/guards/unsaved-changes.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: '/dashboard',
    pathMatch: 'full',
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent),
    title: 'Login - PortOps',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
    title: 'Register - PortOps',
  },
  {
    path: '',
    canActivate: [AuthGuard],
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
        title: 'Dashboard - Port Management',
      },
      {
        path: 'vessels',
        loadChildren: () => import('./features/vessels/vessels.routes').then((m) => m.vesselsRoutes),
        canActivate: [RoleGuard],
        data: { roles: [UserRole.PORT_OPS, UserRole.SHIPPING_AGENT] },
      },
      {
        path: 'berths',
        loadChildren: () => import('./features/berths/berths.routes').then((m) => m.berthsRoutes),
        canActivate: [RoleGuard],
        data: { roles: [UserRole.PORT_OPS, UserRole.SHIPPING_AGENT] },
      },
      {
        path: 'vessel-calls',
        loadChildren: () => import('./features/vessel-calls/vessel-calls.routes').then((m) => m.vesselCallsRoutes),
        canActivate: [RoleGuard],
        data: { roles: [UserRole.PORT_OPS, UserRole.SHIPPING_AGENT] },
      },
      {
        path: 'schedule',
        loadComponent: () => import('./features/schedule/schedule.component').then((m) => m.ScheduleComponent),
        canActivate: [RoleGuard],
        data: { roles: [UserRole.PORT_OPS] },
        title: 'Berth Schedule - Port Management',
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/reports/reports.component').then((m) => m.ReportsComponent),
        canActivate: [RoleGuard],
        data: { roles: [UserRole.PORT_OPS] },
        title: 'Reports - Port Management',
      },
    ],
  },
  {
    path: '**',
    redirectTo: '/dashboard',
  },
];