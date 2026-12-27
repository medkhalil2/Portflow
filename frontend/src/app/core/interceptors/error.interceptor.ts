import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { toast } from 'ngx-sonner';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // Don't show toast for 401 (handled by auth interceptor/components) or auth form endpoints
      if (error.status === 401 || req.url.includes('/auth/login') || req.url.includes('/auth/register')) {
        return throwError(() => error);
      }

      // Extract error message
      let message = 'An unexpected error occurred';
      let description: string | undefined;

      if (error.status === 0) {
        message = 'Unable to connect to the server. Please check your connection.';
      } else if (error.error?.error) {
        message = error.error.error;
      } else if (error.message) {
        message = error.message;
      }

      if (error.error?.details) {
        description = JSON.stringify(error.error.details, null, 2);
      }

      // Show toast for non-validation errors
      if (error.status !== 400 || !error.error?.code?.includes('VALIDATION')) {
        toast.error(message, { description });
      }

      return throwError(() => error);
    })
  );
};