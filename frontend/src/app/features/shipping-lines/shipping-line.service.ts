import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ShippingLine, PaginatedResponse } from '@port-management/shared';

@Injectable({ providedIn: 'root' })
export class ShippingLineService {
  private readonly API_URL = `${environment.apiUrl}/shipping-lines`;

  constructor(private http: HttpClient) {}

  getShippingLines(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Observable<PaginatedResponse<ShippingLine>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<PaginatedResponse<ShippingLine>>(this.API_URL, { params: httpParams });
  }

  getShippingLine(id: string): Observable<{ data: ShippingLine }> {
    return this.http.get<{ data: ShippingLine }>(`${this.API_URL}/${id}`);
  }

  createShippingLine(data: Partial<ShippingLine>): Observable<{ data: ShippingLine }> {
    return this.http.post<{ data: ShippingLine }>(this.API_URL, data);
  }

  updateShippingLine(id: string, data: Partial<ShippingLine>): Observable<{ data: ShippingLine }> {
    return this.http.patch<{ data: ShippingLine }>(`${this.API_URL}/${id}`, data);
  }

  deleteShippingLine(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.API_URL}/${id}`);
  }
}