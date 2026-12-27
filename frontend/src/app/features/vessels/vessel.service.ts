import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Vessel, VesselType, PaginatedResponse } from '@port-management/shared';

@Injectable({ providedIn: 'root' })
export class VesselService {
  private readonly API_URL = `${environment.apiUrl}/vessels`;

  constructor(private http: HttpClient) {}

  getVessels(params?: {
    page?: number;
    limit?: number;
    search?: string;
    type?: VesselType;
    operatorId?: string;
  }): Observable<PaginatedResponse<Vessel>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<PaginatedResponse<Vessel>>(this.API_URL, { params: httpParams });
  }

  getVessel(id: string): Observable<{ data: Vessel }> {
    return this.http.get<{ data: Vessel }>(`${this.API_URL}/${id}`);
  }

  createVessel(vessel: Partial<Vessel>): Observable<{ data: Vessel }> {
    return this.http.post<{ data: Vessel }>(this.API_URL, vessel);
  }

  updateVessel(id: string, vessel: Partial<Vessel>): Observable<{ data: Vessel }> {
    return this.http.patch<{ data: Vessel }>(`${this.API_URL}/${id}`, vessel);
  }

  deleteVessel(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.API_URL}/${id}`);
  }

  getVesselTypes(): Observable<{ data: VesselType[] }> {
    return this.http.get<{ data: VesselType[] }>(`${this.API_URL}/types/list`);
  }
}