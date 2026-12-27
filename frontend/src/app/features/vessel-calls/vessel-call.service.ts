import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  VesselCall,
  VesselCallWithDetails,
  VesselCallListParams,
  VesselCallStatus,
  PaginatedResponse,
  BerthAssignmentRequest,
  BerthAllocationSuggestion,
  BerthOptimizationResult,
} from '@port-management/shared';
import { environment } from '../../../environments/environment';
@Injectable({ providedIn: 'root' })
export class VesselCallService {
  private readonly API_URL = `${environment.apiUrl}/vessel-calls`;

  constructor(private http: HttpClient) {}

  getVesselCalls(params?: VesselCallListParams): Observable<PaginatedResponse<VesselCallWithDetails>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<PaginatedResponse<VesselCallWithDetails>>(this.API_URL, { params: httpParams });
  }

  getVesselCall(id: string): Observable<{ data: VesselCallWithDetails }> {
    return this.http.get<{ data: VesselCallWithDetails }>(`${this.API_URL}/${id}`);
  }

  createVesselCall(data: {
    vesselId: string;
    requestedETA: string;
    requestedETD: string;
    priority?: number;
    tideWindow: { earliest: string; latest: string; start?: string; end?: string };
  }): Observable<{ data: VesselCall }> {
    return this.http.post<{ data: VesselCall }>(this.API_URL, data);
  }

  updateVesselCall(id: string, data: Partial<VesselCall>): Observable<{ data: VesselCall }> {
    return this.http.patch<{ data: VesselCall }>(`${this.API_URL}/${id}`, data);
  }

  suggestAllocation(id: string): Observable<BerthAllocationSuggestion> {
    return this.http.post<BerthAllocationSuggestion>(`${this.API_URL}/${id}/suggest`, {});
  }

  assignBerth(id: string, data: BerthAssignmentRequest): Observable<{ data: VesselCall }> {
    return this.http.patch<{ data: VesselCall }>(`${this.API_URL}/${id}/assign`, data);
  }

  updateStatus(id: string, status: VesselCallStatus): Observable<{ data: VesselCall }> {
    return this.http.patch<{ data: VesselCall }>(`${this.API_URL}/${id}/status`, { status });
  }

  deleteVesselCall(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.API_URL}/${id}`);
  }

  optimizeAll(): Observable<BerthOptimizationResult> {
    return this.http.post<BerthOptimizationResult>(`${environment.apiUrl}/vessel-calls/optimize`, {});
  }
}