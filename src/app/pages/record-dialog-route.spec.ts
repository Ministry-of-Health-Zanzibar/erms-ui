import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom, of, Subject } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../services/authentication/permission.service';
import { ConversationService } from '../services/conversation.service';
import { LetterDocumentsService } from '../services/letters/letter-documents.service';
import { PartientService } from '../services/partient/partient.service';
import { PatienthistoryService } from '../services/partient/patienthistory.service';
import { ReferralService } from '../services/Referral/referral.service';
import { FollowsService } from '../services/Referral/follows.service';
import { TelemedicineService } from '../services/telemedicine/telemedicine.service';
import { PatiantComponent } from './partient/patiant/patiant.component';
import { DiagnosisService } from '../services/system-configuration/diagnosis.service';
import { ReasonsService } from '../services/system-configuration/reasons.service';
import { ViewpatientfromhospitalComponent } from './partient/viewpatientfromhospital/viewpatientfromhospital.component';
import { ViewReferralsComponent } from './referrals/view-referrals/view-referrals.component';
import { SearchfollowUpComponent } from './referrals/followup/searchfollow-up/searchfollow-up.component';
import { TelemedicineComponent } from './telemedicine/telemedicine.component';
import { followUpRecordsDialog } from './record-dialog-route';

describe('Routed record dialogs', () => {
  const patient = {name: 'Example Patient', patient_histories: [], patient_list: []};
  const data = {patient_histories_id: 42, status_tracking: {label: 'Pending'}, status: 'pending', patient};
  let harness: RouterTestingHarness;
  let dialogs: MatDialog;
  let getHistory: jasmine.Spy;
  let getPatients: jasmine.Spy;
  let getPatientHistories: jasmine.Spy;
  let getReferral: jasmine.Spy;
  let getReport: jasmine.Spy;
  let getFollowUp: jasmine.Spy;
  let getConversations: jasmine.Spy;
  let getHospitalPatients: jasmine.Spy;
  let getReferrals: jasmine.Spy;
  let updateStatus: jasmine.Spy;
  const hospital = '/pages/patient/patientfromhospital';
  const patients = '/pages/patient/partient';
  const historyTable = '/pages/patient/patient-table/12';
  const referrals = '/pages/config/referrals';

  beforeEach(async () => {
    getHistory = jasmine.createSpy().and.returnValue(of({status: true, data}));
    getPatients = jasmine.createSpy().and.returnValue(of({data: [{...patient, patient_id: 12}]}));
    getPatientHistories = jasmine.createSpy().and.returnValue(of({statusCode: 200, data: {
      patient: {...patient, patient_id: 12, matibabu_card: 'M12',
        patient_histories: [{patient_histories_id: 42, file_number: 'F42'}]},
    }}));
    getReferral = jasmine.createSpy().and.returnValue(of({data: {patient, referral_id: 7, status: 'Confirmed',
      hospital: { referral_type_code: 'REFTYPE2' }, case_history: data}}));
    getConversations = jasmine.createSpy().and.returnValue(of({data: []}));
    getHospitalPatients = jasmine.createSpy().and.returnValue(of({data: []}));
    getReferrals = jasmine.createSpy().and.returnValue(of({data: []}));
    getFollowUp = jasmine.createSpy().and.returnValue(of({data: {
      patient, status: 'Confirmed', referrals: [{ referral_id: 7 }],
      hospital_letters: [{letter_id: 1, outcome: 'Follow-up', next_appointment_date: '2027-02-10'}],
    }}));
    getReport = jasmine.createSpy().and.returnValue(of({data: {patient, referral_number: 'REF-7', bills: []}}));
    updateStatus = jasmine.createSpy().and.returnValue(of({success: true}));
    TestBed.configureTestingModule({providers: [
      provideRouter([
        {path: 'pages/telemedicine', component: TelemedicineComponent, children: [followUpRecordsDialog()]},
        {path: 'pages/patient', loadChildren: () => import('./partient/partient.module').then(m => m.PartientModule)},
        {path: 'pages/config/referrals', loadChildren: () => import('./referrals/referrals.module').then(m => m.ReferralsModule)},
      ]),
      provideLocationMocks(), provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(),
      {provide: PermissionService, useValue: {parmissionMatched: (p: string[]) => !p.includes('Undo Patient History Workflow'), hasAnyStoredRole: () => false, isHospitalDoctor: () => false}},
      {provide: FollowsService, useValue: {getFollowListById: getFollowUp}},
      {provide: PartientService, useValue: {
        getPartients: getPatients, getPartientById: getHistory, updateStatus,
        getPartientHistoryListById: getPatientHistories,
        searchPatientEligibility: () => of({success: true}),
      }},
      {provide: DiagnosisService, useValue: {getAllDiagnosis: () => of({data: []})}},
      {provide: ReasonsService, useValue: {getAllReasons: () => of({data: []})}},
      {provide: PatienthistoryService, useValue: {getAllBodyList: getHospitalPatients}},
      {provide: ReferralService, useValue: {getReferralById: getReferral, getReportById: getReport, getAllRefferal: getReferrals, addReferralFlight: () => of({})}},
      {provide: TelemedicineService, useValue: {getRequests: () => of({data: []})}},
      {provide: ConversationService, useValue: {getConversations, markAsRead: () => of({})}},
      {provide: LetterDocumentsService, useValue: {}},
      {provide: FeedbackService, useValue: {fire: () => {}}},
    ]});
    dialogs = TestBed.inject(MatDialog);
    TestBed.inject(Router).setUpLocationChangeListener();
    harness = await RouterTestingHarness.create();
  });

  async function settle() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function nextNavigation() {
    return firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
  }

  it('preserves the hospital list and closes only the nested conversation', async () => {
    const hospitalList = await harness.navigateByUrl(hospital, ViewpatientfromhospitalComponent);
    hospitalList.searchTerm = 'Example';
    hospitalList.statusFilter = 'pending';
    hospitalList.currentPage = 3;
    const list = harness.routeNativeElement;
    await harness.navigateByUrl(hospital + '/42');
    await settle();
    expect(getHistory).toHaveBeenCalledWith(42);
    const dialog = document.querySelector<HTMLElement>('.record-details-dialog')!;
    expect(dialog.textContent).toContain('Medical History Details');
    expect(dialog.textContent).toContain('Example Patient');
    expect(dialog.textContent).toContain('Request Telemedicine');
    const content = dialog.querySelector<HTMLElement>('.medical-history-page')!;
    const close = dialog.querySelector<HTMLButtonElement>('[aria-label="Close details"]')!;
    expect(content.clientHeight).toBeGreaterThan(0);
    expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
    expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth + 1);
    const top = close.getBoundingClientRect().top;
    content.scrollTop = 300;
    expect(close.getBoundingClientRect().top).toBe(top);
    content.scrollTop = 0;
    dialog.querySelector<HTMLButtonElement>('.conversation-button')!.click();
    await settle();
    expect(getConversations).toHaveBeenCalledWith(42);
    expect(dialogs.openDialogs.length).toBe(2);
    dialogs.openDialogs[1].close();
    await settle();
    expect(dialogs.openDialogs.length).toBe(1);
    const closed = nextNavigation();
    close.click();
    await closed;
    await settle();
    expect(TestBed.inject(Router).url).toBe(hospital);
    expect(harness.routeNativeElement).toBe(list);
    expect(hospitalList.currentPage).toBe(3);
    expect(hospitalList.searchTerm).toBe('Example');
    expect(hospitalList.statusFilter).toBe('pending');
    expect(getHospitalPatients).toHaveBeenCalledTimes(1);
    expect(dialogs.openDialogs.length).toBe(0);
  });

  it('refreshes a changed list once on close with the same filters, sort and page, showing progress until complete', async () => {
    const list = await harness.navigateByUrl(hospital, ViewpatientfromhospitalComponent);
    list.searchTerm = 'Example';
    list.statusFilter = 'pending';
    list.currentPage = 3;
    list.sort.active = 'name';
    list.sort.direction = 'desc';
    await harness.navigateByUrl(hospital + '/42');
    await settle();
    const pending = new Subject<unknown>();
    getHospitalPatients.and.returnValue(pending);
    document.querySelector<HTMLButtonElement>('.record-details-dialog .workflow-button--primary')!.click();
    await settle();
    expect(updateStatus).toHaveBeenCalledWith(42, {status: 'reviewed'});
    expect(getHospitalPatients).toHaveBeenCalledTimes(1);
    const closed = nextNavigation();
    dialogs.openDialogs[0].close();
    await closed;
    await settle();
    expect(getHospitalPatients).toHaveBeenCalledTimes(2);
    expect(getHospitalPatients.calls.mostRecent().args[0]).toEqual({
      page: 3, per_page: 10, search: 'Example', status: 'pending',
    });
    expect(harness.routeNativeElement?.querySelector('app-table-region app-loading-state svg')).toBeTruthy();
    pending.next({data: []});
    pending.complete();
    await settle();
    expect(harness.routeNativeElement?.querySelector('app-table-region app-loading-state')).toBeNull();
    expect(list.sort.active).toBe('name');
    expect(list.sort.direction).toBe('desc');
  });

  it('does not refresh after a rejected workflow change', async () => {
    updateStatus.and.returnValue(of({success: false}));
    await harness.navigateByUrl(hospital + '/42');
    await settle();
    document.querySelector<HTMLButtonElement>('.record-details-dialog .workflow-button--primary')!.click();
    expect(updateStatus).toHaveBeenCalled();
    const closed = nextNavigation();
    dialogs.openDialogs[0].close();
    await closed;
    await settle();
    expect(getHospitalPatients).toHaveBeenCalledTimes(1);
  });

  it('preserves history-mode referral links and closes a bookmarked dialog to the list', async () => {
    await harness.navigateByUrl(referrals + '/more/7?type=history');
    await settle();
    expect(getReferral).toHaveBeenCalledWith('7', 'history');
    expect(document.querySelector('.record-details-dialog')?.textContent)
      .toContain('Patient Referral Information and Medical History Details');
    dialogs.openDialogs[0].close();
    await settle();
    expect(TestBed.inject(Router).url).toBe(referrals);
    expect(getReferrals).toHaveBeenCalledTimes(1);
  });

  it('opens the individual report over the same referrals table and closes without reloading', async () => {
    const list = await harness.navigateByUrl(referrals, ViewReferralsComponent);
    list.currentPage = 3;
    list.searchTerm = 'Example';
    const opened = nextNavigation();
    list.displayReport({referrals: [{referral_id: 7}]});
    await opened;
    await settle();
    expect(getReport).toHaveBeenCalledWith('7');
    const dialog = document.querySelector<HTMLElement>('.record-details-dialog')!;
    expect(dialog.textContent).toContain('Individual referral report');
    expect(dialog.textContent).toContain('Example Patient');
    expect(dialog.textContent).toContain('Payment information');
    const content = dialog.querySelector<HTMLElement>('.individual-report-page')!;
    const close = dialog.querySelector<HTMLButtonElement>('[aria-label="Close report"]')!;
    const top = close.getBoundingClientRect().top;
    expect(content.clientHeight).toBeGreaterThan(0);
    expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth + 1);
    content.scrollTop = content.scrollHeight;
    expect(content.scrollTop).toBeGreaterThan(0);
    expect(close.getBoundingClientRect().top).toBe(top);
    const closed = nextNavigation();
    close.click();
    await closed;
    await settle();
    expect(TestBed.inject(Router).url).toBe(referrals);
    expect(dialogs.openDialogs.length).toBe(0);
    expect(harness.routeDebugElement?.componentInstance).toBe(list);
    expect(list.currentPage).toBe(3);
    expect(list.searchTerm).toBe('Example');
    expect(getReferrals).toHaveBeenCalledTimes(1);
  });

  it('opens a bookmarked individual report and returns to the referrals list', async () => {
    await harness.navigateByUrl(referrals + '/individual-report/7');
    await settle();
    expect(document.querySelector('.record-details-dialog #print-area')?.textContent).toContain('REF-7');
    dialogs.openDialogs[0].close();
    await settle();
    expect(TestBed.inject(Router).url).toBe(referrals);
    expect(getReferrals).toHaveBeenCalledTimes(1);
  });

  it('keeps the follow-up search in place and refreshes only after a saved outcome', async () => {
    const url = referrals + '/searchfollow-up';
    const list = await harness.navigateByUrl(url, SearchfollowUpComponent);
    list.currentPage = 2;
    list.searchTerm = 'Example';
    const opened = nextNavigation();
    list.viewfollowup({referrals: [{referral_id: 7}]});
    await opened;
    await settle();
    const dialog = document.querySelector<HTMLElement>('.record-details-dialog')!;
    expect(dialog.textContent).toContain('Patient follow-up records');
    expect(dialog.textContent).toContain('Example Patient');
    expect(dialog.textContent).toContain('2027-02-10');
    expect(getFollowUp).toHaveBeenCalledOnceWith('7');
    const action = dialog.querySelector<HTMLButtonElement>('.follow-up-actions button')!;
    action.click();
    await settle();
    expect(dialogs.openDialogs.length).toBe(2);
    dialogs.openDialogs[1].close(false);
    await settle();
    expect(getFollowUp).toHaveBeenCalledTimes(1);
    action.click();
    await settle();
    dialogs.openDialogs[1].close(true);
    await settle();
    expect(getFollowUp).toHaveBeenCalledTimes(2);
    expect(getReferrals).toHaveBeenCalledTimes(1);
    const closed = nextNavigation();
    dialog.querySelector<HTMLButtonElement>('[aria-label="Close follow-up records"]')!.click();
    await closed;
    await settle();
    expect(TestBed.inject(Router).url).toBe(url);
    expect(harness.routeDebugElement?.componentInstance).toBe(list);
    expect(getReferrals).toHaveBeenCalledTimes(2);
    expect(getReferrals.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({page: 2, search: 'Example'}));
  });

  it('closes a bookmarked follow-up to referrals without reloading the list', async () => {
    await harness.navigateByUrl(referrals + '/view-follow-up/7');
    await settle();
    expect(getFollowUp).toHaveBeenCalledOnceWith('7');
    dialogs.openDialogs[0].close();
    await settle();
    expect(TestBed.inject(Router).url).toBe(referrals);
    expect(getReferrals).toHaveBeenCalledTimes(1);
  });

  it('returns to the filtered telemedicine queue on Back from follow-up records', async () => {
    spyOn(Storage.prototype, 'getItem').and.callFake(key => key === 'roles' ? 'ROLE TELEMEDICINE COORDINATOR' : null);
    const requests = spyOn(TestBed.inject(TelemedicineService), 'getRequests').and.returnValue(of({data: [{
      reference: 'TM-7', patient, origin: 'patient_history_workflow', status: 'returned_to_patient_history',
      coordinator_scheduled_at: '2026-02-10T08:00:00Z', latest_report: {}, follow_up_referral_id: 7,
    }]}) as any);
    const url = '/pages/telemedicine?patient_histories_id=42';
    const queue = await harness.navigateByUrl(url, TelemedicineComponent);
    const opened = nextNavigation();
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a[href*="view-follow-up"]')!.click();
    await opened;
    await settle();
    expect(getFollowUp).toHaveBeenCalledOnceWith('7');
    const back = nextNavigation();
    TestBed.inject(Location).back();
    await back;
    await settle();
    expect(TestBed.inject(Router).url).toBe(url);
    expect(harness.routeDebugElement?.componentInstance).toBe(queue);
    expect(dialogs.openDialogs.length).toBe(0);
    expect(requests).toHaveBeenCalledTimes(1);
  });

  it('keeps a referral open while viewing and closing the flight form', async () => {
    await harness.navigateByUrl(referrals + '/more/7?type=referral');
    await settle();
    expect(getReferral).toHaveBeenCalledWith('7', 'referral');
    const dialog = document.querySelector<HTMLElement>('.record-details-dialog')!;
    dialog.querySelector<HTMLButtonElement>('.referral-action-button--flight')!.click();
    await settle();
    expect(dialogs.openDialogs[0].disableClose).toBeTrue();
    expect(dialog.querySelector('.flight-dialog')).toBeTruthy();
    dialog.querySelector<HTMLButtonElement>('.flight-dialog__button--secondary')!.click();
    await settle();
    expect(dialog.querySelector('.flight-dialog')).toBeNull();
    expect(dialogs.openDialogs.length).toBe(1);
    expect(dialogs.openDialogs[0].disableClose).toBeFalse();
    const closed = nextNavigation();
    dialogs.openDialogs[0].close();
    await closed;
    await settle();
    expect(getReferrals).toHaveBeenCalledTimes(1);
  });

  it('refreshes referrals once on Back after saving a flight, then skips refresh for a new read-only visit', async () => {
    await harness.navigateByUrl(referrals);
    const url = referrals + '/more/7?type=referral';
    await harness.navigateByUrl(url);
    await settle();
    dialogs.openDialogs[0].componentInstance.saveFlightInformation({referral_id: 7});
    expect(getReferrals).toHaveBeenCalledTimes(1);
    const back = nextNavigation();
    TestBed.inject(Location).back();
    await back;
    await settle();
    expect(getReferrals).toHaveBeenCalledTimes(2);
    await harness.navigateByUrl(url);
    await settle();
    const closed = nextNavigation();
    dialogs.openDialogs[0].close();
    await closed;
    await settle();
    expect(getReferrals).toHaveBeenCalledTimes(2);
  });

  it('keeps both lists mounted when opening a patient and an individual history', async () => {
    const list = await harness.navigateByUrl(patients, PatiantComponent);
    list.currentPage = 3;
    list.searchTerm = 'Example';
    const opened = nextNavigation();
    list.displayMoreData({patient_id: 12});
    await opened;
    await settle();
    expect(getPatientHistories).toHaveBeenCalledOnceWith(12);
    expect(dialogs.openDialogs.length).toBe(1);
    const modal = document.querySelector<HTMLElement>('.record-details-dialog')!;
    expect(modal.textContent).toContain('Patient medical history');
    expect(modal.textContent).toContain('Example Patient');
    expect(modal.textContent).toContain('F42');
    const body = modal.querySelector<HTMLElement>('.patient-history-content')!;
    expect(body.querySelectorAll('table').length).toBe(2);
    expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
    const details = nextNavigation();
    body.querySelector<HTMLElement>('td.mat-column-actions span')!.click();
    await details;
    await settle();
    expect(getHistory).toHaveBeenCalledWith(42);
    expect(dialogs.openDialogs.length).toBe(2);
    const back = nextNavigation();
    TestBed.inject(Location).back();
    await back;
    await settle();
    expect(TestBed.inject(Router).url).toBe(historyTable);
    expect(dialogs.openDialogs.length).toBe(1);
    expect(modal.isConnected).toBeTrue();
    const closed = nextNavigation();
    modal.querySelector<HTMLButtonElement>('[aria-label="Close patient medical history"]')!.click();
    await closed;
    await settle();
    expect(dialogs.openDialogs.length).toBe(0);
    expect(TestBed.inject(Router).url).toBe(patients);
    expect(harness.routeDebugElement?.componentInstance).toBe(list);
    expect(list.currentPage).toBe(3);
    expect(list.searchTerm).toBe('Example');
    expect(getPatientHistories).toHaveBeenCalledTimes(1);
    expect(getPatients).toHaveBeenCalledTimes(1);
  });

  it('refreshes the open history table after adding a record and the patient list once on close', async () => {
    await harness.navigateByUrl(historyTable);
    await settle();
    const modal = document.querySelector<HTMLElement>('.record-details-dialog')!;
    const add = modal.querySelector<HTMLButtonElement>('.ui-section-card__actions button')!;
    add.click();
    await settle();
    expect(dialogs.openDialogs.length).toBe(2);
    expect(dialogs.openDialogs[1].componentInstance.data.patient_id).toBe(12);
    dialogs.openDialogs[1].close({success: false});
    await settle();
    expect(getPatientHistories).toHaveBeenCalledTimes(1);
    add.click();
    await settle();
    dialogs.openDialogs[1].close({success: true});
    await settle();
    expect(getPatientHistories).toHaveBeenCalledTimes(2);
    expect(getPatients).toHaveBeenCalledTimes(1);
    dialogs.openDialogs[0].close();
    await settle();
    expect(TestBed.inject(Router).url).toBe(patients);
    expect(getPatients).toHaveBeenCalledTimes(2);
  });

  it('opens a bookmarked history above the patient table and closes one level at a time', async () => {
    await harness.navigateByUrl(historyTable + '/history/42');
    await settle();
    expect(dialogs.openDialogs.length).toBe(2);
    expect(getPatientHistories).toHaveBeenCalledOnceWith(12);
    expect(getHistory).toHaveBeenCalledOnceWith(42);
    dialogs.openDialogs[1].close();
    await settle();
    expect(TestBed.inject(Router).url).toBe(historyTable);
    expect(dialogs.openDialogs.length).toBe(1);
    dialogs.openDialogs[0].close();
    await settle();
    expect(TestBed.inject(Router).url).toBe(patients);
    expect(dialogs.openDialogs.length).toBe(0);
  });

  it('keeps the original patient history URL usable', async () => {
    await harness.navigateByUrl('/pages/patient/patient/42');
    await settle();
    expect(getHistory).toHaveBeenCalledWith(42);
    expect(dialogs.openDialogs.length).toBe(1);
  });
});
