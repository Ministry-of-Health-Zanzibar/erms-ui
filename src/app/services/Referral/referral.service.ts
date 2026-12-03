import { tableDataContext } from '@core/table-data-context';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment.prod';



@Injectable({
  providedIn: 'root'
})
export class ReferralService {

  private baseUrl: string = `${environment.baseUrl}`;
  private href = `${this.baseUrl}referrals`;
  private href_byid = `${this.baseUrl}patient-histories`;
  private bill = `${this.baseUrl}bills`;
  private comment = `${this.baseUrl}referralLetters/comment/referral`;
  private href_withBill = `${this.baseUrl}referralwithbills`;
  private href_letter = `${this.baseUrl}referralLetters`;
  private referralFlights = `${this.baseUrl}referral-flights`;

  constructor(private http: HttpClient) {}

  public addReferralLetter(referral: any): Observable<any> {
    return this.http.post(this.href_letter,referral);
  }

  getReportById(id: number) {
    return this.http.get(`${this.baseUrl}reports/showEverythingByReferralId/${id}`, { context: tableDataContext() });
  }

  public addReferralFlight(data: any): Observable<any> {
    return this.http.post(
      this.referralFlights,
      data
    );
  }

  /**
 * Get flight information for a referral
 */
public getReferralFlights(referralId: number): Observable<any> {
  return this.http.get(
    `${this.referralFlights}/referral/${referralId}`
  );
}

public getReferralFlight(id: number): Observable<any> {
  return this.http.get(
    `${this.referralFlights}/${id}`
  );
}

public updateReferralFlight(
  id: number,
  data: any
): Observable<any> {
  return this.http.put(
    `${this.referralFlights}/${id}`,
    data
  );
}

public deleteReferralFlight(id: number): Observable<any> {
  return this.http.delete(
    `${this.referralFlights}/${id}`
  );
}

  public getAllRefferal(options: { page?: number; per_page?: number; search?: string; status?: string; has_followup?: boolean } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<any>(this.href, { params, context: tableDataContext() });
  }

  public getReferralById(
    id: any,
    type: 'referral' | 'history' = 'referral'
  ): Observable<any> {
  
    const params = new HttpParams()
      .set('type', type);
  
    return this.http.get<any>(
      `${this.href}/${id}`,
      { params, context: tableDataContext() }
    );
  }

  public getReferralsById(id: any): Observable<any> {
    return this.http.get<any>(`${this.href_byid}/${id}`);
  }

  public addReferral(referral: any): Observable<any> {
    return this.http.post(this.href,referral);
  }

  public deleteReferral(id:any): Observable<any>{
    return this.http.delete(`${this.href}/${id}`);
  }

  public updateReferral(referral:any, id:any): Observable<any>{
    return this.http.patch(`${this.href}/${id}`,referral)
  }

  public changeConfirmedHospital(id: number, data: {
    hospital_id: number;
    expected_hospital_id: number | null;
    reason: string;
  }): Observable<{ message: string; letter_reissued: boolean }> {
    return this.http.patch<{ message: string; letter_reissued: boolean }>(`${this.href}/${id}/confirmed-hospital`, data);
  }

  public unblockReferral(id: any): Observable<any> {
    return this.http.patch(`${this.href}/unBlock/${id}`, {});
  }

  public getReferralwithBills(): Observable<any> {
    return this.http.get<any>(this.href_withBill, { context: tableDataContext() });
  }

  public getBillById(id: any): Observable<any> {
    return this.http.get<any>(`${this.bill}/${id}`);
  }

  public getCommentById(id: any): Observable<any> {
    return this.http.get<any>(`${this.comment}/${id}`);
  }

}
