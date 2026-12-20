import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment.prod';

export interface TelemedicineHistory {
  file_number: string | null;
  referring_doctor: string | null;
  referring_date: string | null;
  case_type: string | null;
  reason: string | null;
  diagnoses: string[];
  history_of_presenting_illness: string | null;
  physical_findings: string | null;
  investigations: string | null;
  management_done: string | null;
  documents: string[];
  missing: string[];
}

@Injectable({ providedIn: 'root' })
export class TelemedicineService {
  private readonly baseUrl = `${environment.baseUrl}telemedicine`;

  constructor(private readonly http: HttpClient) {}

  getRequests(options: { page?: number; per_page?: number; search?: string; status?: string; request_type?: string; patient_histories_id?: number } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });
    return this.http.get<any>(`${this.baseUrl}/requests`, { params, headers: { 'X-Skip-Cache': 'true' } });
  }

  getCaseHistory(id: number): Observable<{data: TelemedicineHistory}> {
    return this.http.get<{data: TelemedicineHistory}>(`${this.baseUrl}/requests/${id}/history`, {
      headers: { 'X-Skip-Cache': 'true' },
    });
  }

  getCasePdf(id: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/requests/${id}/history/pdf`, {
      responseType: 'blob', headers: { 'X-Skip-Cache': 'true' },
    });
  }

  getHospitals(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/hospitals`, { headers: { 'X-Skip-Cache': 'true' } });
  }

  getCoordinators(hospitalId: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/hospitals/${hospitalId}/coordinators`, { headers: { 'X-Skip-Cache': 'true' } });
  }

  getDoctors(hospitalId: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/hospitals/${hospitalId}/doctors`, { headers: { 'X-Skip-Cache': 'true' } });
  }

  createRequest(payload: FormData): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/requests`, payload);
  }

  schedule(requestId: number, payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/requests/${requestId}/appointment`, payload);
  }

  reviewAppointment(requestId: number, payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/requests/${requestId}/appointment-decision`, payload);
  }

  uploadReport(requestId: number, payload: FormData): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/requests/${requestId}/report`, payload);
  }

  updateReport(requestId: number, reportId: number, payload: FormData): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/requests/${requestId}/reports/${reportId}`, payload);
  }

  recordDecision(requestId: number, payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/requests/${requestId}/decision`, payload);
  }

  getFollowUpLetter(requestId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/requests/${requestId}/follow-up-letter`, { responseType: 'blob' });
  }

  getFile(url: string): Observable<Blob> {
    return this.http.get(url, { responseType: 'blob' });
  }
}
