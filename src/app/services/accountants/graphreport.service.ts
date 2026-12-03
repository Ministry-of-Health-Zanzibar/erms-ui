import { tableDataContext } from '@core/table-data-context';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment.prod';
import { Observable } from 'rxjs';

interface HospitalReferralSummary {
  hospitals?: { hospital_id: number; hospital_name: string; referrals_count: number }[];
  [key: string]: unknown;
}

@Injectable({
  providedIn: 'root',
})
export class GraphreportService {
  private baseUrl: string = `${environment.baseUrl}`;
  private href = `${this.baseUrl}dashboard/totals`;

  constructor(private http: HttpClient) {}

  public getDocumentPerWeekReport(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}accountant/reports/reportPerWeekly`
    );
  }

  public getMonthRefferalByGender(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}reports/getMonthlyMaleAndFemaleReferralReport`
    );
  }

  public getAnalyticalReferalTrend(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}analytics/referral-trend`
    );
  }

  public getDocumentPerMonthReport(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}accountant/reports/reportPerMonthly`
    );
  }

  public getSourceReport(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}accountant/reports/reportBySourceType`
    );
  }

  public getDocumentTypeReport(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}accountant/reports/reportPerDocumentType`
    );
  }

  public getReportreferralByHospital(): Observable<HospitalReferralSummary> {
    return this.http.get<HospitalReferralSummary>(`${this.baseUrl}reports/referralByHospital`, {
      headers: { 'X-Skip-Cache': 'true' },
    });
  }

  public getReportreferralreferralsByReason(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}reports/referralsByGender`);
  }

  public getCount(): Observable<any> {
    return this.http.get<any>(this.href);
  }

  getOtherDiagnosesList(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}other-diagnoses-list`, { context: tableDataContext() });
  }
}
