import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UtilizationReport, TurnaroundReport } from '@port-management/shared';

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly API_URL = `${environment.apiUrl}/reports`;

  constructor(private http: HttpClient) {}

  getUtilizationReport(params?: {
    dateFrom?: string;
    dateTo?: string;
    berthId?: string;
  }): Observable<{ data: UtilizationReport[] }> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<{ data: UtilizationReport[] }>(`${this.API_URL}/utilization`, { params: httpParams });
  }

  getTurnaroundReport(params?: {
    dateFrom?: string;
    dateTo?: string;
    vesselType?: string;
  }): Observable<{ data: TurnaroundReport[] }> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<{ data: TurnaroundReport[] }>(`${this.API_URL}/turnaround`, { params: httpParams });
  }

  getSummary(): Observable<{ data: any }> {
    return this.http.get<{ data: any }>(`${this.API_URL}/summary`);
  }

  exportUtilizationCsv(params?: {
    dateFrom?: string;
    dateTo?: string;
  }): Observable<Blob> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get(`${this.API_URL}/export/csv`, { params: httpParams, responseType: 'blob' });
  }
}