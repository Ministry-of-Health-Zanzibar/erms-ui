import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatStepper } from '@angular/material/stepper';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../../../services/authentication/permission.service';
import { PartientService } from '../../../services/partient/partient.service';
import { LocationService } from '../../../services/system-configuration/location.service';
import { ReasonsService } from '../../../services/system-configuration/reasons.service';
import { DiagnosisService } from '../../../services/system-configuration/diagnosis.service';
import { PartientFormComponent } from './partient-form.component';

describe('PartientFormComponent', () => {
  let component: PartientFormComponent;
  let fixture: ComponentFixture<PartientFormComponent>;
  let patients: jasmine.SpyObj<PartientService>;
  const location = { location_id: 'ZAN-001', location_name: 'Test location' };

  beforeEach(async () => {
    patients = jasmine.createSpyObj('PartientService', ['searchPatientEligibility', 'addPartient']);
    await TestBed.configureTestingModule({
      imports: [PartientFormComponent, NoopAnimationsModule],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: {} },
        { provide: PermissionService, useValue: { hasAnyStoredRole: () => false } },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
        { provide: FeedbackService, useValue: { fire: jasmine.createSpy('fire'), toast: jasmine.createSpy('toast') } },
        { provide: PartientService, useValue: patients },
        { provide: LocationService, useValue: { getLocation: () => of({ data: [location] }) } },
        { provide: ReasonsService, useValue: { getAllReasons: () => of({ data: [] }) } },
        { provide: DiagnosisService, useValue: { searchDiagnosis: () => of({ data: [] }) } },
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(PartientFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function footerButton(text: string): HTMLButtonElement {
    return [...fixture.nativeElement.querySelectorAll('.ui-form-dialog__actions button')]
      .find((button: HTMLButtonElement) => button.textContent!.includes(text));
  }

  it('keeps the location selected by the eligibility lookup and requires a new selection if edited', fakeAsync(() => {
    patients.searchPatientEligibility.and.returnValue(of({
      success: true,
      data: {
        location_id: location.location_id, name: 'Ali Juma', zan_id: '123456789',
        date_of_birth: '2010-01-01', gender: 'Male', phone: '0777000000',
      },
    }));
    patients.addPartient.and.returnValue(of({}));
    const locationControl = component.patientForm.get('basicInfo.location_id')!;
    expect(locationControl.hasError('required')).toBeTrue();

    component.patientForm.get('basicInfo.matibabu_card')!.setValue('123456789012');
    tick(300);
    expect(locationControl.value).toEqual(location);

    component.locationFilterCtrl.setValue('Typed location');
    expect(locationControl.hasError('required')).toBeTrue();
    component.onLocationSelected(location);
    component.patientForm.get('historyInfo')!.patchValue({
      file_number: 'A-1', referring_date: new Date(), reason_id: 1, diagnosis_ids: [1],
      history_of_presenting_illness: 'History', physical_findings: 'Findings',
      investigations: 'Investigations', management_done: 'Management',
    });
    component.selectedFile = new File([], 'history.pdf', { type: 'application/pdf' });
    component.onSubmit();
    expect(patients.addPartient.calls.mostRecent().args[0].get('location_id')).toBe('ZAN-001');
    flush();
  }));

  it('preserves special characters in the Step 2 referral letter when registering a patient', () => {
    patients.addPartient.and.returnValue(of({}));
    component.patientForm.patchValue({
      basicInfo: {
        name: 'Sample', matibabu_card: '123456789012', zan_id: '123456789',
        date_of_birth: new Date(1990, 0, 1), gender: 'Male', phone: '0777000000', location_id: 1,
      },
      historyInfo: { referring_date: new Date(), reason_id: component.customReasonOption, diagnosis_ids: [1] },
    }, { emitEvent: false });
    component.onReasonChange(component.customReasonOption);
    fixture.detectChanges();
    const fields = {
      file_number: 'REF/26-#01(A)',
      custom_reason: "ENT & O'Brien’s review + follow-up",
      history_of_presenting_illness: 'Pain < 2 days, fever ≥ 38°C',
      physical_findings: 'SpO₂ 97% | BP 120/80 mmHg',
      investigations: 'Na⁺ 140 mmol/L, WBC > 10 × 10⁹/L',
      management_done: 'O₂ @ 2 L/min + 5 µg ± 1 µg',
    };
    for (const [key, value] of Object.entries(fields)) {
      const input = fixture.nativeElement.querySelector(`[formControlName="${key}"]`);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    component.selectedFile = new File(['test'], 'referral.pdf', { type: 'application/pdf' });
    component.onSubmit();
    expect(patients.addPartient).toHaveBeenCalledTimes(1);
    const data: FormData = patients.addPartient.calls.mostRecent().args[0];
    for (const [key, value] of Object.entries(fields)) {
      expect(data.get(key)).withContext(key).toBe(value);
    }
  });

  it('shows card and ID format guidance only after invalid fields have been touched', fakeAsync(() => {
    const card = component.patientForm.get('basicInfo.matibabu_card')!;
    const id = component.patientForm.get('basicInfo.zan_id')!;
    const cardField = fixture.nativeElement.querySelector('input[formcontrolname="matibabu_card"]').closest('mat-form-field');
    const idField = fixture.nativeElement.querySelector('input[formcontrolname="zan_id"]').closest('mat-form-field');
    const message = (field: HTMLElement) => field.querySelector('mat-error')?.textContent || '';
    expect(message(cardField)).toBe('');
    expect(message(idField)).toBe('');

    card.setValue('1234', { emitEvent: false }); card.markAsTouched();
    id.setValue('1234567', { emitEvent: false }); id.markAsTouched();
    fixture.detectChanges(); flush(); fixture.detectChanges();
    expect(message(cardField)).toContain('Use the 12-digit card number when available.');
    expect(message(idField)).toContain('This ID is Mandatory');
    expect(id.hasError('pattern')).toBeTrue();

    card.setValue('123456789012', { emitEvent: false });
    id.setValue('12345678', { emitEvent: false });
    fixture.detectChanges(); flush(); fixture.detectChanges();
    expect(card.valid).toBeTrue(); expect(id.valid).toBeTrue();
    expect(message(cardField)).toBe(''); expect(message(idField)).toBe('');
    id.setValue('123456789', { emitEvent: false });
    expect(id.valid).toBeTrue();
    id.setValue('ABCDEFGH', { emitEvent: false });
    expect(id.hasError('pattern')).toBeTrue();
    card.setValue('', { emitEvent: false }); id.setValue('', { emitEvent: false });
    fixture.detectChanges(); flush(); fixture.detectChanges();
    expect(message(cardField)).toContain('Matibabu card number is required.');
    expect(message(idField)).toContain('This ID is Mandatory');
    flush();
  }));

  it('keeps the shared header and footer outside the scrolling form body', fakeAsync(() => {
    fixture.nativeElement.style.height = '480px';
    fixture.nativeElement.style.width = '900px';
    fixture.nativeElement.querySelector('.patient-dialog').style.maxHeight = '480px';
    fixture.detectChanges(); flush(); fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('app-form-header');
    const body = fixture.nativeElement.querySelector('.ui-form-dialog__body');
    const footer = fixture.nativeElement.querySelector('.ui-form-dialog__actions');
    expect(body.contains(header)).toBeFalse();
    expect(body.contains(footer)).toBeFalse();
    expect(footer.closest('form')).toBeTruthy();
    expect(footer.textContent).toContain('Step 1 of 3');
    expect(footerButton('Cancel')).toBeTruthy();
    expect(footerButton('Continue to referral letter')).toBeTruthy();
    const footerTop = footer.getBoundingClientRect().top;
    body.scrollTop = body.scrollHeight;
    expect(footer.getBoundingClientRect().top).toBe(footerTop);
    expect(body.getBoundingClientRect().bottom).toBeLessThanOrEqual(footerTop + 1);
    expect(fixture.nativeElement.querySelector('.patient-dialog').getBoundingClientRect().height).toBeLessThanOrEqual(480);
    flush();
  }));

  it('preserves linear validation and adjusts height as Back/Continue changes the active step', fakeAsync(() => {
    const stepper = fixture.debugElement.query(By.directive(MatStepper)).componentInstance as MatStepper;
    footerButton('Continue to referral letter').click(); fixture.detectChanges(); flush();
    expect(stepper.selectedIndex).toBe(0);

    component.patientForm.get('basicInfo')!.patchValue({
      name: 'Ali Juma', matibabu_card: '123456789012', zan_id: '123456789',
      date_of_birth: new Date(1990, 0, 1), gender: 'Male', phone: '0777000000', location_id: 1,
    }, { emitEvent: false });
    fixture.detectChanges();
    footerButton('Continue to referral letter').click(); fixture.detectChanges(); flush(); fixture.detectChanges();
    expect(stepper.selectedIndex).toBe(1);
    footerButton('Continue to coverage').click(); fixture.detectChanges(); flush();
    expect(stepper.selectedIndex).toBe(1);

    component.patientForm.get('historyInfo')!.patchValue({
      file_number: 'A-1', referring_date: new Date(), reason_id: 1, diagnosis_ids: [1],
      history_of_presenting_illness: 'History', physical_findings: 'Findings',
      investigations: 'Investigations', management_done: 'Management',
    }, { emitEvent: false });
    fixture.detectChanges();
    const historyHeight = fixture.nativeElement.querySelector('.patient-dialog').getBoundingClientRect().height;
    footerButton('Continue to coverage').click(); fixture.detectChanges(); flush(); fixture.detectChanges();
    expect(stepper.selectedIndex).toBe(2);
    expect(fixture.nativeElement.querySelector('.patient-dialog').getBoundingClientRect().height).toBeLessThan(historyHeight);
    expect(footerButton('Save patient').disabled).toBeFalse();
    const submit = spyOn(component, 'onSubmit');
    footerButton('Save patient').click(); fixture.detectChanges(); flush();
    expect(submit).toHaveBeenCalledTimes(1);
    footerButton('Back').click(); fixture.detectChanges(); flush(); fixture.detectChanges();
    expect(stepper.selectedIndex).toBe(1);
    const restoredHeight = fixture.nativeElement.querySelector('.patient-dialog').getBoundingClientRect().height;
    expect(Math.abs(restoredHeight - historyHeight)).toBeLessThan(2);
    flush();
  }));
});

describe('Patient edit attachments', () => {
  let patients: jasmine.SpyObj<PartientService>;
  let fixture: ComponentFixture<PartientFormComponent>;
  let hospital: boolean;

  beforeEach(() => {
    hospital = true;
    patients = jasmine.createSpyObj('PartientService', ['showForUpdate', 'updatePatient']);
    patients.updatePatient.and.returnValue(of({}));
    TestBed.configureTestingModule({
      imports: [PartientFormComponent, NoopAnimationsModule],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { patient: { patient_id: 8 } } },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy() } },
        { provide: MatDialog, useValue: { open: jasmine.createSpy().and.returnValue({ afterClosed: () => of(null) }) } },
        { provide: PermissionService, useValue: { hasAnyStoredRole: () => hospital } },
        { provide: FeedbackService, useValue: { toast: jasmine.createSpy(), fire: jasmine.createSpy() } },
        { provide: PartientService, useValue: patients },
        { provide: LocationService, useValue: { getLocation: () => of({ data: [] }) } },
        { provide: ReasonsService, useValue: { getAllReasons: () => of({ data: [] }) } },
        { provide: DiagnosisService, useValue: {} },
      ],
    });
  });

  function edit(hasResult = true) {
    patients.showForUpdate.and.returnValue(of({ data: {
      patient: { name: 'Sample', matibabu_card: '123456789012', zan_id: '123456789',
        date_of_birth: '2001-01-01', gender: 'Female', phone: '0777000000', location_details: { location_id: 3 } },
      history: { history_id: 12, file_number: 'A-1', referring_date: '2026-10-10', reason_details: { reason_id: 1 },
        diagnoses: [{ diagnosis_id: 2 }], history_file: 'letter.pdf', has_investigation_result: hospital && hasResult,
        history_of_presenting_illness: 'Note', investigations: 'Tests', management_done: 'Treatment', physical_findings: 'Findings' },
    }}));
    fixture = TestBed.createComponent(PartientFormComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function pick(selector: string, file: File) {
    const picker = fixture.nativeElement.querySelector(selector);
    const transfer = new DataTransfer();
    transfer.items.add(file);
    picker.files = transfer.files;
    picker.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('previews both saved documents for the selected history and omits unchanged files', () => {
    const form = edit();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.patient-uploads .patient-upload').length).toBe(2);
    const http = TestBed.inject(HttpTestingController);
    const previews = root.querySelectorAll<HTMLButtonElement>('app-history-documents button');
    expect(previews.length).toBe(2);
    ['history_file', 'mri_file'].forEach((key, i) => {
      previews[i].click();
      http.expectOne(req => req.url.endsWith('/patients/showForUpdate/8/documents/12/' + key))
        .flush(new Blob(['sample'], { type: i ? 'image/png' : 'application/pdf' }));
    });
    http.verify();
    expect(TestBed.inject(MatDialog).open).toHaveBeenCalledTimes(2);
    form.onSubmit();
    const data = patients.updatePatient.calls.mostRecent().args[1];
    expect(data.get('history_id')).toBe('12');
    expect(data.has('mri_file')).toBeFalse();
    expect(data.has('history_file')).toBeFalse();
  });

  it('requires a missing investigation result and submits a valid replacement independently', () => {
    const form = edit(false);
    form.onSubmit();
    expect(form.mriFile.hasError('required')).toBeTrue();
    pick('app-case-document-input input', new File(['invalid'], 'invalid.txt'));
    form.onSubmit();
    expect(patients.updatePatient).not.toHaveBeenCalled();
    pick('app-case-document-input input', new File(['image'], 'result.png', { type: 'image/png' }));
    form.onSubmit();
    const data = patients.updatePatient.calls.mostRecent().args[1];
    expect((data.get('mri_file') as File).name).toBe('result.png');
    expect(data.has('history_file')).toBeFalse();
  });

  it('can cancel a result replacement and submit only the new letter', () => {
    const form = edit();
    pick('app-case-document-input input', new File(['image'], 'new.jpg'));
    fixture.nativeElement.querySelector('app-case-document-input button').click();
    pick('#history-file-input', new File(['letter'], 'updated.pdf', { type: 'application/pdf' }));
    form.onSubmit();
    const data = patients.updatePatient.calls.mostRecent().args[1];
    expect(data.has('mri_file')).toBeFalse();
    expect((data.get('history_file') as File).name).toBe('updated.pdf');
  });

  it('rejects an invalid letter and lets the user replace both attachments together', () => {
    const form = edit();
    pick('#history-file-input', new File(['image'], 'invalid.png', { type: 'image/png' }));
    form.onSubmit();
    expect(patients.updatePatient).not.toHaveBeenCalled();
    pick('#history-file-input', new File(['letter'], 'new.pdf', { type: 'application/pdf' }));
    pick('app-case-document-input input', new File(['scan'], 'new.jpg', { type: 'image/jpeg' }));
    form.onSubmit();
    const data = patients.updatePatient.calls.mostRecent().args[1];
    expect((data.get('history_file') as File).name).toBe('new.pdf');
    expect((data.get('mri_file') as File).name).toBe('new.jpg');
  });

  it('keeps the result picker and preview hidden for other roles', () => {
    hospital = false;
    const form = edit();
    expect(fixture.nativeElement.querySelector('app-case-document-input')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('app-history-documents button').length).toBe(1);
    expect(form.patientForm.get('historyInfo.mri_file')).toBeNull();
  });
});
