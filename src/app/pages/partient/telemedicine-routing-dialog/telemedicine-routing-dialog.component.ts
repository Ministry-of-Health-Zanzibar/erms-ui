import { CaseDocumentInputComponent } from '../case-document-input.component';
import { FormFieldDirective } from '@shared/ui';
import { FormHeaderComponent } from '@shared/ui';
import { CommonModule } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';

@Component({
  selector: 'app-telemedicine-routing-dialog',
  standalone: true,
  imports: [
    CaseDocumentInputComponent,
    FormFieldDirective,
    FormHeaderComponent,
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatRadioModule,
  ],
  templateUrl: './telemedicine-routing-dialog.component.html',
  styleUrl: './telemedicine-routing-dialog.component.scss',
})
export class TelemedicineRoutingDialogComponent {
  hospitalReportFile: File | null = null;

  readonly form = this.formBuilder.group({
    telemedicine_reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(4000)]],
    hospital_report_text: ['', Validators.maxLength(20000)],
    next_appointment_date: [''],
    identityType: new FormControl<'birth_file' | 'passport_file' | null>(null, Validators.required),
    identityFile: new FormControl<File | null>(null, Validators.required),
  });

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly dialogRef: MatDialogRef<TelemedicineRoutingDialogComponent>,
    @Inject(MAT_DIALOG_DATA) readonly data: { patientName?: string; mode?: 'patient_history_workflow' | 'hospital_follow_up' } | null,
  ) {}

  get isHospitalFollowUp(): boolean {
    return this.data?.mode === 'hospital_follow_up';
  }

  onHospitalReportFile(event: Event): void {
    this.hospitalReportFile = (event.target as HTMLInputElement).files?.[0] || null;
  }

  submit(): void {
    const hospitalReport = String(this.form.controls.hospital_report_text.value || '').trim();
    if ((!this.isHospitalFollowUp && this.form.invalid)
      || (this.isHospitalFollowUp && (this.form.controls.hospital_report_text.invalid || (!hospitalReport && !this.hospitalReportFile)))) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const reason = String(value.telemedicine_reason || '').trim();
    this.dialogRef.close({
      telemedicine_reason: reason,
      origin: this.isHospitalFollowUp ? 'hospital_follow_up' : 'patient_history_workflow',
      hospital_report_text: hospitalReport,
      next_appointment_date: value.next_appointment_date || '',
      hospital_report_file: this.hospitalReportFile,
      ...(!this.isHospitalFollowUp && value.identityType ? { [value.identityType]: value.identityFile } : {}),
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
