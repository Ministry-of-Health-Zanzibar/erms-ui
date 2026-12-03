import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { FormFieldDirective, FormHeaderComponent, LoadingStateComponent, SearchableSelectDirective } from '@shared/ui';
import { getApiErrorMessage } from '@shared/utils/api-error';
import { finalize } from 'rxjs';
import { ReferralService } from '../../../services/Referral/referral.service';
import { HospitalService } from '../../../services/system-configuration/hospital.service';

export interface ChangeConfirmedHospitalData {
  referralId: number;
  hospitalId: number | null;
  hospitalName: string;
}

interface HospitalOption {
  hospital_id: number;
  hospital_name: string;
  deleted_at?: string | null;
}

@Component({
  selector: 'app-change-confirmed-hospital-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatSelectModule, FormFieldDirective,
    FormHeaderComponent, LoadingStateComponent, SearchableSelectDirective,
  ],
  templateUrl: './change-confirmed-hospital-dialog.component.html',
})
export class ChangeConfirmedHospitalDialogComponent implements OnInit {
  readonly data = inject<ChangeConfirmedHospitalData>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<ChangeConfirmedHospitalDialogComponent, string>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hospitalService = inject(HospitalService);
  private readonly referralService = inject(ReferralService);
  readonly form = inject(FormBuilder).group({
    hospitalId: [null as number | null, Validators.required],
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(2000)]],
  });

  hospitals: HospitalOption[] = [];
  loading = true;
  saving = false;
  errorMessage = '';

  ngOnInit(): void {
    this.hospitalService.getAllHospital().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading = false),
    ).subscribe({
      next: (response: { data: HospitalOption[] }) => {
        this.hospitals = response.data.filter(hospital =>
          !hospital.deleted_at && Number(hospital.hospital_id) !== this.data.hospitalId,
        );
        if (this.hospitals.length === 0) {
          this.errorMessage = 'There are no other active hospitals to select.';
        }
      },
      error: (error: unknown) => {
        this.errorMessage = getApiErrorMessage(error, 'Unable to load hospitals.');
      },
    });
  }

  close(): void {
    if (!this.saving) {
      this.dialog.close();
    }
  }

  save(): void {
    const { hospitalId, reason } = this.form.getRawValue();
    if (this.loading || this.saving || this.form.invalid || hospitalId === null || !reason) {
      return;
    }

    this.errorMessage = '';
    this.saving = true;
    this.dialog.disableClose = true;
    this.referralService.changeConfirmedHospital(this.data.referralId, {
      hospital_id: hospitalId,
      expected_hospital_id: this.data.hospitalId,
      reason: reason.trim(),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.saving = false;
        this.dialog.disableClose = false;
      }),
    ).subscribe({
      next: response => this.dialog.close(response.message),
      error: (error: unknown) => {
        this.errorMessage = getApiErrorMessage(error, 'Unable to change the confirmed hospital.');
      },
    });
  }
}
