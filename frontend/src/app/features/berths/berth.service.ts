import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Berth, BerthStatus, PaginatedResponse } from '@port-management/shared';
import { BerthBooking } from '../../shared/components/berth-lanes/berth-lanes.component';

@Injectable({ providedIn: 'root' })
export class BerthService {
  private readonly API_URL = `${environment.apiUrl}/berths`;

  constructor(private http: HttpClient) {}

  getBerths(params?: {
    page?: number;
    limit?: number;
    status?: BerthStatus;
    search?: string;
  }): Observable<PaginatedResponse<Berth>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<PaginatedResponse<Berth>>(this.API_URL, { params: httpParams });
  }

  getBerth(id: string): Observable<{ data: Berth }> {
    return this.http.get<{ data: Berth }>(`${this.API_URL}/${id}`);
  }

  createBerth(berth: Partial<Berth>): Observable<{ data: Berth }> {
    return this.http.post<{ data: Berth }>(this.API_URL, berth);
  }

  updateBerth(id: string, berth: Partial<Berth>): Observable<{ data: Berth }> {
    return this.http.patch<{ data: Berth }>(`${this.API_URL}/${id}`, berth);
  }

  updateBerthStatus(id: string, status: BerthStatus): Observable<{ data: Berth }> {
    return this.http.patch<{ data: Berth }>(`${this.API_URL}/${id}/status`, { status });
  }

  deleteBerth(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.API_URL}/${id}`);
  }

  getBookings(id: string, from: Date, to: Date, excludeCallId?: string): Observable<{ data: BerthBooking[] }> {
    let params = new HttpParams().set('from', from.toISOString()).set('to', to.toISOString());
    if (excludeCallId) params = params.set('exclude', excludeCallId);
    return this.http.get<{ data: BerthBooking[] }>(`${this.API_URL}/${id}/bookings`, { params });
  }
}