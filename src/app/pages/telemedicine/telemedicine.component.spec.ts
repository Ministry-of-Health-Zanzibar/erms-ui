import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { OverlayContainer } from '@angular/cdk/overlay';
import { of, Subject } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../../services/authentication/permission.service';
import { TelemedicineService } from '../../services/telemedicine/telemedicine.service';
import { TelemedicineComponent } from './telemedicine.component';

describe('Telemedicine work queue', () => {
  const request = {
    telemedicine_request_id: 12, reference: 'TM-12', patient: { name: 'Test patient' },
    origin: 'patient_history_workflow', request_type: 'follow_up', status: 'awaiting_coordinator',
  };
  const scheduled = { ...request, telemedicine_request_id: 13, reference: 'TM-13',
    status: 'appointment_confirmed', coordinator_scheduled_at: '2022-04-12T07:00:00Z' };
  const complete = { ...scheduled, telemedicine_request_id: 14, reference: 'TM-14',
    status: 'returned_to_patient_history', latest_report: { report_text: 'Result recorded' }, follow_up_referral_id: 82 };
  let fixture: ComponentFixture<TelemedicineComponent>;
  let api: jasmine.SpyObj<TelemedicineService>;
  let overlay: HTMLElement;
  let rows: HTMLTableRowElement[];

  beforeEach(async () => {
    spyOn(Storage.prototype, 'getItem').and.callFake(key => key === 'roles' ? 'ROLE TELEMEDICINE COORDINATOR' : null);
    api = jasmine.createSpyObj('TelemedicineService', ['getRequests', 'schedule', 'getCaseHistory', 'getCasePdf', 'uploadReport', 'updateReport']);
    api.updateReport.and.returnValue(of({}));
    api.getRequests.and.returnValue(of({ data: [request, scheduled, complete] }));
    api.schedule.and.returnValue(of({}));
    await TestBed.configureTestingModule({
      imports: [TelemedicineComponent],
      providers: [
        provideRouter([]), provideNoopAnimations(),
        { provide: PermissionService, useValue: { parmissionMatched: () => false, isSuperAdmin: () => false } },
        { provide: TelemedicineService, useValue: api },
        { provide: FeedbackService, useValue: { success: () => {}, error: () => {} } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TelemedicineComponent);
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
    fixture.detectChanges();
    rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
  });

  it('offers follow-up only after scheduling and a result, using the linked referral', () => {
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain('New');
    expect(rows[0].textContent).not.toContain('Follow up');
    expect(rows[1].textContent).not.toContain('Follow up');
    expect(rows[2].textContent).toContain('Existing');
    expect(rows[2].querySelector('a')?.getAttribute('href')).toContain('/view-follow-up/82');
    expect(fixture.componentInstance.canFollowUp({ ...complete, status: 'cancelled' })).toBeFalse();
    expect(fixture.componentInstance.canFollowUp({ ...complete, coordinator_scheduled_at: null })).toBeFalse();
  });

  // Material attaches the dialog to the application overlay outside the fixture.
  function renderDialog(): void {
    TestBed.inject(ApplicationRef).tick();
  }

  it('shows appointment progress and prevents a second save until the response', () => {
    const pending = new Subject<any>();
    api.schedule.and.returnValue(pending);
    const component = fixture.componentInstance;
    component.openAction(request, 'schedule');
    renderDialog();
    component.scheduleForm.patchValue({scheduled_at: '2025-01-10T14:30'});
    component.submitSchedule(request);
    component.submitSchedule(request);
    renderDialog();
    expect(api.schedule).toHaveBeenCalledTimes(1);
    expect(overlay.querySelector('.workflow-progress svg')).toBeTruthy();
    expect(overlay.textContent).toContain('Scheduling appointment');
    pending.next({});
    pending.complete();
    renderDialog();
    expect(component.saving).toBeFalse();
    expect(overlay.querySelector('.workflow-progress')).toBeNull();
  });

  it('shows upload progress and restores the form for retry after an error', () => {
    const pending = new Subject<any>();
    api.uploadReport.and.returnValue(pending);
    const component = fixture.componentInstance;
    component.openAction(scheduled, 'report');
    renderDialog();
    component.selectedFile = new File(['sample'], 'result.pdf');
    component.submitReport(scheduled);
    renderDialog();
    expect(overlay.textContent).toContain('Uploading result');
    expect(overlay.querySelector('mat-dialog-content[inert]')).toBeTruthy();
    pending.error({status: 500});
    renderDialog();
    expect(overlay.querySelector('.workflow-progress')).toBeNull();
    expect(overlay.querySelector('mat-dialog-content[inert]')).toBeNull();
    expect(overlay.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBeFalse();
  });

  it('opens the result form from the upload icon for the scheduled request', () => {
    const button = rows[1].querySelector<HTMLButtonElement>('[aria-label="Record result for TM-13"]')!;
    expect(button.textContent?.trim()).toBe('upload_file');
    button.click();
    renderDialog();
    expect(overlay.textContent).toContain('TM-13');
    expect(overlay.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('opens the selected result with the eye button', () => {
    rows[2].querySelector<HTMLButtonElement>('[aria-label="View details for TM-14"]')!.click();
    renderDialog();
    expect(overlay.textContent).toContain('Result recorded');
    expect(overlay.textContent).toContain('TM-14');
  });

  it('allows the uploader to edit a completed result without replacing its file', () => {
    expect(rows[2].querySelector('[aria-label="Edit result for TM-14"]')).toBeNull();
    fixture.componentInstance.requests = [{
      ...complete, can_edit_report: true, latest_report: {
        ...complete.latest_report, telemedicine_report_id: 51, original_name: 'result.pdf', file_url: 'report/file',
      },
    }];
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Edit result for TM-14"]').click();
    renderDialog();
    expect(overlay.textContent).toContain('result.pdf');
    const text = overlay.querySelector('textarea')!;
    expect(text.value).toBe('Result recorded');
    text.value = 'Corrected summary';
    text.dispatchEvent(new Event('input'));
    renderDialog();
    overlay.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const [requestId, reportId, payload] = api.updateReport.calls.mostRecent().args;
    expect([requestId, reportId]).toEqual([14, 51]);
    expect(payload.get('report_text')).toBe('Corrected summary');
    expect(payload.has('report_file')).toBeFalse();
    expect(api.getRequests).toHaveBeenCalledTimes(2);
  });

  it('submits a replacement file and allows clearing an optional summary', () => {
    const component = fixture.componentInstance;
    component.selectedFile = new File(['test'], 'corrected.pdf');
    component.submitReport({...complete, can_edit_report: true, latest_report: {telemedicine_report_id: 51}});
    const payload = api.updateReport.calls.mostRecent().args[2];
    expect((payload.get('report_file') as File).name).toBe('corrected.pdf');
    expect(payload.get('report_text')).toBe('');
  });

  it('loads the selected history and opens one combined PDF for the coordinator', () => {
    api.getCaseHistory.and.returnValue(of({data: {
      file_number: 'FILE-18', diagnoses: ['Sample diagnosis'], documents: ['Medical history', 'Passport', 'MRI report'], missing: [],
    }} as any));
    const pdf = new Blob(['sample'], {type: 'application/pdf'});
    api.getCasePdf.and.returnValue(of(pdf));
    const component = fixture.componentInstance;
    const viewer = spyOn<any>(component, 'viewDocument');
    component.openAction({...request, patient_histories_id: 18}, 'details');
    renderDialog();
    expect(api.getCaseHistory).toHaveBeenCalledWith(12);
    expect(overlay.textContent).toContain('FILE-18');
    expect(overlay.textContent).toContain('Sample diagnosis');
    const open = Array.from(overlay.querySelectorAll('button')).find(b => b.textContent?.includes('View combined PDF'));
    open!.click();
    expect(api.getCasePdf).toHaveBeenCalledWith(12);
    expect(viewer).toHaveBeenCalledWith(pdf, 'telemedicine-12.pdf');
  });

  it('prefills the scheduled time in EAT and saves only a changed time', () => {
    const button = rows[1].querySelector<HTMLButtonElement>('[aria-label="Reschedule TM-13"]')!;
    expect(button.textContent?.trim()).toBe('event_available');
    expect(rows[2].querySelector('[aria-label^="Reschedule"]')).toBeNull();
    button.click();
    renderDialog();
    const input = overlay.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    const submit = overlay.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(input.value).toBe('2022-04-12T10:00');
    expect(submit.disabled).toBeTrue();
    input.value = '2022-04-13T14:30';
    input.dispatchEvent(new Event('input'));
    renderDialog();
    submit.click();
    expect(api.schedule).toHaveBeenCalledOnceWith(13, { scheduled_at: '2022-04-13T14:30' });
  });

  it('keeps hospital assignments when changing a confirmed doctor appointment', () => {
    const legacy = { ...request, origin: 'legacy', status: 'appointment_confirmed',
      latest_appointment: { scheduled_at: '2022-04-12T07:00:00Z', hospital_id: 1, assigned_doctor_id: 2, telemedicine_coordinator_id: 3 } };
    const component = fixture.componentInstance;
    expect(component.canScheduleRequest(legacy)).toBeTrue();
    component.hospitals = [{ hospital_id: 1 }];
    spyOn(component, 'onHospitalSelected');
    component.openAction(legacy, 'schedule');
    component.scheduleForm.patchValue({ scheduled_at: '2022-04-15T13:30' });
    component.submitSchedule(legacy);
    expect(api.schedule).toHaveBeenCalledOnceWith(12, {
      hospital_id: '1', assigned_doctor_id: '2', telemedicine_coordinator_id: '3', scheduled_at: '2022-04-15T13:30',
    });
  });

  it('submits a past date and time from the scheduling dialog for the selected request', () => {
    const button = rows[0].querySelector<HTMLButtonElement>('[aria-label="Schedule TM-12"]')!;
    expect(button.textContent?.trim()).toBe('event_available');
    button.click();
    renderDialog();
    const input = overlay.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    input.value = '2020-02-03T07:15';
    input.dispatchEvent(new Event('input'));
    renderDialog();
    expect(input.checkValidity()).toBeTrue();
    overlay.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    expect(api.schedule).toHaveBeenCalledWith(12, { scheduled_at: '2020-02-03T07:15' });
    expect(api.getRequests).toHaveBeenCalledTimes(2);
  });
});
