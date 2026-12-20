import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../../../services/authentication/permission.service';
import { PartientService } from '../../../services/partient/partient.service';
import { TelemedicineService } from '../../../services/telemedicine/telemedicine.service';
import { TelemedicineRoutingDialogComponent } from '../telemedicine-routing-dialog/telemedicine-routing-dialog.component';
import { PatientDetailsComponent } from './patient-details.component';

describe('PatientDetailsComponent', () => {
  let fixture: ComponentFixture<PatientDetailsComponent>;
  let hospital: boolean;
  let api: jasmine.SpyObj<TelemedicineService>;
  let changed: jasmine.Spy;
  let getHistory: jasmine.Spy;
  const history = {
    patient_histories_id: 42, patient: { patient_id: 12, name: 'Sample Patient' },
    status_tracking: { label: 'Pending' },
  };
  const request = {
    patient_histories_id: 42, telemedicine_request_id: 7, reference: 'TM-7',
    status: 'awaiting_coordinator',
  };

  beforeEach(async () => {
    hospital = true;
    changed = jasmine.createSpy();
    api = jasmine.createSpyObj('TelemedicineService', ['createRequest', 'getRequests']);
    api.getRequests.and.returnValue(of({data: []}));
    getHistory = jasmine.createSpy().and.returnValue(of({status: true, data: history}));
    const paramMap = convertToParamMap({id: '42'});
    await TestBed.configureTestingModule({
      imports: [PatientDetailsComponent],
      providers: [
        provideNoopAnimations(),
        {provide: ActivatedRoute, useValue: {paramMap: of(paramMap), snapshot: {paramMap}}},
        {provide: PermissionService, useValue: {isHospitalDoctor: () => hospital}},
        {provide: PartientService, useValue: {getPartientById: getHistory}},
        {provide: TelemedicineService, useValue: api},
        {provide: MAT_DIALOG_DATA, useValue: {onRecordChanged: changed}},
        {provide: FeedbackService, useValue: {success: jasmine.createSpy(), error: jasmine.createSpy()}},
      ],
    })
    .compileComponents();
  });

  function render(): HTMLElement {
    fixture = TestBed.createComponent(PatientDetailsComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  function openRequest(root: HTMLElement): TelemedicineRoutingDialogComponent {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.hero-actions button'));
    buttons.find(button => button.textContent?.includes('Request Telemedicine'))!.click();
    return TestBed.inject(MatDialog).openDialogs[0].componentInstance;
  }

  it('keeps the existing view for non-hospital users', () => {
    hospital = false;
    expect(render().textContent).not.toContain('Request Telemedicine');
    fixture.componentInstance.requestTelemedicine();
    expect(TestBed.inject(MatDialog).openDialogs.length).toBe(0);
  });

  it('leaves the record untouched on cancel', async () => {
    const root = render();
    openRequest(root).close();
    await fixture.whenStable();
    expect(api.createRequest).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  for (const field of ['birth_file', 'passport_file'] as const) {
    it('submits only ' + field + ' for the selected history and shows its status', async () => {
      const pending = new Subject<any>();
      api.createRequest.and.returnValue(pending);
      const root = render();
      const dialog = openRequest(root);
      expect(dialog.data?.patientName).toBe('Sample Patient');
      const file = new File(['sample'], 'document.pdf', {type: 'application/pdf'});
      dialog.form.patchValue({telemedicine_reason: '  ', identityType: field, identityFile: file});
      dialog.submit();
      expect(dialog.form.invalid).toBeTrue();
      dialog.form.controls.telemedicine_reason.setValue('  Second opinion  ');
      dialog.submit();
      await fixture.whenStable();
      fixture.detectChanges();
      const body = api.createRequest.calls.mostRecent().args[0];
      expect(body.get('patient_id')).toBe('12');
      expect(body.get('patient_histories_id')).toBe('42');
      expect(body.get('origin')).toBe('patient_history_workflow');
      expect(body.get('request_type')).toBe('follow_up');
      expect(body.get('reason')).toBe('Second opinion');
      expect(body.get(field)).toBe(file);
      expect(body.has(field === 'passport_file' ? 'birth_file' : 'passport_file')).toBeFalse();
      expect(root.querySelector('.hero-actions app-loading-state')).toBeTruthy();
      fixture.componentInstance.requestTelemedicine();
      expect(TestBed.inject(MatDialog).openDialogs.length).toBe(0);
      api.getRequests.and.returnValue(of({data: [request]}));
      pending.next({data: request});
      pending.complete();
      fixture.detectChanges();
      expect(changed).toHaveBeenCalledTimes(1);
      expect(getHistory).toHaveBeenCalledTimes(2);
      expect(root.textContent).toContain('View Telemedicine Status');
      expect(root.textContent).toContain('Awaiting Coordinator');
      expect(root.textContent).not.toContain('Request Telemedicine');
    });
  }

  it('refreshes the appointment and report in place for an existing request', () => {
    getHistory.and.returnValue(of({status: true, data: {...history, telemedicine_workflow: request}}));
    api.getRequests.and.returnValue(of({data: [request]}));
    const root = render();
    expect(root.textContent).not.toContain('Request Telemedicine');
    api.getRequests.and.returnValue(of({data: [{
      ...request, coordinator_scheduled_at: '2027-02-12T10:00:00Z',
      latest_report: {report_text: 'Consultation complete', file_url: 'result.pdf'},
    }]}));
    root.querySelector<HTMLButtonElement>('[aria-controls="patient-telemedicine-status"]')!.click();
    fixture.detectChanges();
    expect(api.getRequests).toHaveBeenCalledWith(jasmine.objectContaining({patient_histories_id: 42}));
    expect(root.textContent).toContain('12 Feb 2027');
    expect(root.textContent).toContain('Consultation complete');
    expect(root.textContent).toContain('View result');
    expect(changed).not.toHaveBeenCalled();
  });

  it('recognizes a duplicate created elsewhere without marking a new change', async () => {
    api.createRequest.and.returnValue(throwError(() => ({status: 409, error: {data: request}})));
    const root = render();
    const dialog = openRequest(root);
    dialog.form.patchValue({telemedicine_reason: 'Review', identityType: 'passport_file',
      identityFile: new File(['sample'], 'passport.pdf')});
    api.getRequests.and.returnValue(of({data: [request]}));
    dialog.submit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('View Telemedicine Status');
    expect(root.textContent).toContain('TM-7');
    expect(changed).not.toHaveBeenCalled();
  });
});
