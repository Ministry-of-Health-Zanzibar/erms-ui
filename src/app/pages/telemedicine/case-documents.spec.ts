import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../../services/authentication/permission.service';
import { PartientService } from '../../services/partient/partient.service';
import { LocationService } from '../../services/system-configuration/location.service';
import { ReasonsService } from '../../services/system-configuration/reasons.service';
import { DiagnosisService } from '../../services/system-configuration/diagnosis.service';
import { PartientFormComponent } from '../partient/partient-form/partient-form.component';
import { TelemedicineRoutingDialogComponent } from '../partient/telemedicine-routing-dialog/telemedicine-routing-dialog.component';

describe('Telemedicine case documents', () => {
  const pdf = new File(['sample'], 'sample.pdf', {type: 'application/pdf'});
  let close: jasmine.Spy;
  let addPartient: jasmine.Spy;
  let hospital: boolean;

  beforeEach(() => {
    hospital = true;
    close = jasmine.createSpy();
    addPartient = jasmine.createSpy().and.returnValue(of({}));
    TestBed.configureTestingModule({
      imports: [PartientFormComponent, TelemedicineRoutingDialogComponent],
      providers: [
        provideNoopAnimations(),
        {provide: MAT_DIALOG_DATA, useValue: {mode: 'patient_history_workflow'}},
        {provide: MatDialogRef, useValue: {close}},
        {provide: PermissionService, useValue: {hasAnyStoredRole: () => hospital}},
        {provide: PartientService, useValue: {addPartient}},
        {provide: FeedbackService, useValue: {toast: () => {}}},
        ...[LocationService, ReasonsService, DiagnosisService].map(provide => ({provide, useValue: {}})),
      ],
    });
  });

  it('uses matching upload cards and keeps MRI selection independent of the referral letter', () => {
    const fixture = TestBed.createComponent(PartientFormComponent);
    const form = fixture.componentInstance;
    spyOn(form, 'loadReasons');
    spyOn(form, 'loadDiagnoses');
    spyOn(form, 'loadLocations');
    fixture.detectChanges();
    const cards = fixture.nativeElement.querySelectorAll('.patient-uploads .patient-upload');
    expect(cards.length).toBe(2);
    for (const card of cards) {
      expect(card.querySelector('mat-icon').textContent).toContain('upload_file');
      expect(card.querySelector('.patient-upload__action').textContent).toContain('Choose file');
    }
    const mri = cards[1].closest('app-case-document-input');
    const input = mri.querySelector('input');
    for (const name of ['report.pdf', 'updated.png']) {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['sample'], name));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(cards[1].textContent).toContain(name);
      expect(cards[1].textContent).toContain('Choose another');
      expect(cards[0].textContent).toContain('Upload referral letter PDF');
    }
    mri.querySelector('button').click();
    fixture.detectChanges();
    expect(form.mriFile.hasError('required')).toBeTrue();
    expect(cards[1].textContent).toContain('Investigation result (required)');
  });

  it('requires the investigation result for hospital registration and sends both files', () => {
    const form = TestBed.createComponent(PartientFormComponent).componentInstance;
    form['initForm']();
    const history = new File(['history'], 'history.pdf');
    form.selectedFile = history;
    form.patientForm.patchValue({
      basicInfo: {name:'Sample', zan_id:'123', date_of_birth:new Date(), gender:'F', phone:'0712345678', location_id:1},
      historyInfo: {file_number:'A1', referring_date:new Date(), reason_id:1, diagnosis_ids:[2],
        history_of_presenting_illness:'sample', physical_findings:'sample', investigations:'sample', management_done:'sample'},
    });
    form.onSubmit();
    expect(addPartient).not.toHaveBeenCalled();
    form.mriFile.setValue(pdf);
    form.onSubmit();
    const data = addPartient.calls.mostRecent().args[0] as FormData;
    expect(data.get('mri_file')).toBe(pdf);
    expect(data.get('history_file')).toBe(history);
  });

  it('leaves non-hospital registration unchanged', () => {
    hospital = false;
    const form = TestBed.createComponent(PartientFormComponent).componentInstance;
    form['initForm']();
    expect(form.patientForm.get('historyInfo.mri_file')).toBeNull();
  });

  function selectFile(input: HTMLInputElement, file: File) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  }

  for (const field of ['birth_file', 'passport_file']) {
    it('requires a document type and sends only the selected ' + field, () => {
      const fixture = TestBed.createComponent(TelemedicineRoutingDialogComponent);
      fixture.detectChanges();
      const dialog = fixture.componentInstance;
      dialog.form.controls.telemedicine_reason.setValue('Sample');
      const root = fixture.nativeElement as HTMLElement;
      const inputs = root.querySelectorAll<HTMLInputElement>('input[type=file]');
      expect(inputs.length).toBe(1);
      expect(inputs[0].multiple).toBeFalse();
      selectFile(inputs[0], pdf);
      dialog.submit();
      expect(close).not.toHaveBeenCalled();
      root.querySelector<HTMLInputElement>('input[type=radio][value="' + field + '"]')!.click();
      fixture.detectChanges();
      expect(root.querySelector('.patient-upload')?.textContent).toContain('sample.pdf');
      dialog.submit();
      const result = close.calls.mostRecent().args[0];
      expect(result[field]).toBe(pdf);
      expect(result[field === 'birth_file' ? 'passport_file' : 'birth_file']).toBeUndefined();
    });
  }

  it('blocks missing, invalid, oversized and removed attachments and submits the replacement', () => {
    const fixture = TestBed.createComponent(TelemedicineRoutingDialogComponent);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    dialog.form.patchValue({telemedicine_reason: 'Sample', identityType: 'birth_file'});
    const input = fixture.nativeElement.querySelector('input[type=file]');
    dialog.submit();
    selectFile(input, new File(['sample'], 'sample.txt'));
    dialog.submit();
    selectFile(input, new File([new Uint8Array(2097153)], 'large.png'));
    dialog.submit();
    selectFile(input, pdf);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('app-case-document-input button').click();
    dialog.submit();
    expect(close).not.toHaveBeenCalled();
    selectFile(input, pdf);
    const replacement = new File(['new'], 'passport.jpg');
    dialog.form.controls.identityType.setValue('passport_file');
    selectFile(input, replacement);
    dialog.submit();
    const result = close.calls.mostRecent().args[0];
    expect(result.passport_file).toBe(replacement);
    expect(result.birth_file).toBeUndefined();
  });

  it('keeps hospital follow-up independent of identity uploads', () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, {useValue: {mode: 'hospital_follow_up'}});
    const fixture = TestBed.createComponent(TelemedicineRoutingDialogComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-case-document-input')).toBeNull();
    fixture.componentInstance.form.controls.hospital_report_text.setValue('Sample');
    fixture.componentInstance.submit();
    expect(close).toHaveBeenCalledWith(jasmine.objectContaining({origin: 'hospital_follow_up'}));
  });
});
