import { tableDataContext } from '@core/table-data-context';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment.prod';

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private baseUrl: string = `${environment.baseUrl}`;
  private href = `${this.baseUrl}userAccounts`;
  private hospitalUrl = `${this.baseUrl}hospitals/internal-referral-hospitals`;

  
  private href_member = `${this.baseUrl}userAccounts/board-members`;

  constructor(private http: HttpClient) {}

  public getAllMemberList(): Observable<any> {
    return this.http.get<any>(this.href_member);
  }

  public getAllUsers(options: { page?: number; per_page?: number; search?: string } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<any>(this.href, { context: tableDataContext(), params });
  }

  public addUser(user: any): Observable<any> {
    return this.http.post(this.href, user);
  }

  public getUserById(id: any) {
    return this.http.get<any>(`${this.href}/${id}`);
  }

  public getRoleHistory(userId: number, page = 1): Observable<any> {
    return this.http.get(`${this.href}/${userId}/role-history`, {
      params: { page, per_page: 10 },
      context: tableDataContext(),
    });
  }

  public getMyProfile(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}profile`);
  }

  public updateMyProfile(profile: any): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}profile`, profile);
  }

  public getHospitalRoles(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}hospital-roles`);
  }

  public getHospitalOptions(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}hospital-options`);
  }

  public updateMyHospitalRole(payload: { hospital_id: number; hospital_role_id: number }): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}profile/hospital-role`, payload);
  }

  public getMyHospitalChangeRequests(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}profile/hospital-change-requests`);
  }

  public requestHospitalChange(payload: {
    current_hospital_id: number;
    requested_hospital_id: number;
    reason: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}profile/hospital-change-requests`, payload);
  }

  public getHospitalChangeRequests(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}hospital-change-requests`);
  }

  public reviewHospitalChangeRequest(requestId: number, payload: { status: 'approved' | 'rejected'; review_note?: string }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}hospital-change-requests/${requestId}/review`, payload);
  }

  public getHospitalAssignments(userId: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}users/${userId}/hospital-assignments`);
  }

  public updateHospitalAssignment(userId: number, payload: {
    current_hospital_id: number;
    hospital_id: number;
    hospital_role_id: number;
  }): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}users/${userId}/hospital-assignments`, payload);
  }

  public updateUser(user: any,id: any): Observable<any> {
    return this.http.put(`${this.href}/${id}`, user);
  }

  public blockUser(id:any): Observable<any>{
    return this.http.delete(`${this.href}/${id}`);
  }

  public activateUser(id:any): Observable<any>{
    return this.http.get(`${this.baseUrl}unBlockUser/${id}`)
  }

  public getLogs(options: {
    page?: number;
    per_page?: number;
    search?: string;
    action?: string;
    module?: string;
    user_id?: number;
    entity_id?: number;
    patient_history_id?: number;
    patient_id?: number;
    date_from?: string;
    date_to?: string;
  } = {}): Observable<any>{
    let params = new HttpParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get(`${this.baseUrl}audit-logs`, { context: tableDataContext(), params });
  }

  public getAuditLog(id: number): Observable<any> {
    return this.http.get(`${this.baseUrl}audit-logs/${id}`);
  }

  // assign hospital to user
  public assignHospitalToUser(userId: number, payload: any): Observable<any> {
    return this.http.post(`${this.baseUrl}users/${userId}/assign-hospital`, payload);
  }

  // Optional: method to fetch hospitals
  public getHospitals(): Observable<any> {
    return this.http.get(`${this.hospitalUrl}`);
  }

   resetPassword(userId: number): Observable<any> {
    const headers = new HttpHeaders({
      Authorization: `Bearer ${localStorage.getItem('token')}`
    });

    return this.http.post(
      `${this.baseUrl}resetPassword`,
      { user_id: userId },
      { headers }
    );
  }


}
