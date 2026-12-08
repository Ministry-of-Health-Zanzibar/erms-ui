import { FormFieldDirective } from '@shared/ui';
import { SearchableSelectDirective } from '@shared/ui';
import { FormHeaderComponent } from '@shared/ui';
import { CommonModule } from '@angular/common';
import { inject, Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCardModule } from '@angular/material/card';
import { UserService } from '../../../services/users/user.service';
import { FeedbackService } from '@shared/services/feedback.service';
import { EMPTY, finalize, forkJoin, Subject, takeUntil, debounceTime, distinctUntilChanged, switchMap } from 'rxjs';
import { LoadingStateComponent } from '@shared/ui';
import { getApiErrorMessage } from '@shared/utils/api-error';

interface HospitalRoleOption {
  id: number;
  name: string;
}

interface RoleOptionSelection {
  id?: number;
  name: string;
  create?: boolean;
}

@Component({
  selector: 'app-assign-user-hospital',
  standalone: true,
  imports: [
    FormFieldDirective,
    SearchableSelectDirective,
    FormHeaderComponent,
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCardModule,
    LoadingStateComponent
  ],
  templateUrl: './assign-user-hospital.component.html',
  styleUrls: ['./assign-user-hospital.component.scss']
})
export class AssignUserHospitalComponent implements OnInit, OnDestroy {
  private readonly uiFeedback = inject(FeedbackService);
  private readonly onDestroy = new Subject<void>();

  assignForm!: FormGroup;
  hospitals: any[] = [];
  assignments: any[] = [];
  roles: HospitalRoleOption[] = [];
  filteredRoles: HospitalRoleOption[] = [];
  selectedRoleId: number | null = null;
  newRoleConfirmed = false;
  roleError = '';
  editingAssignment: any = null;
  editHospitalId: number | null = null;
  editRoleId: number | null = null;
  loading = false;

  constructor(
    private fb: FormBuilder,
    private userService: UserService,
    public dialogRef: MatDialogRef<AssignUserHospitalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any
  ) {}

  ngOnInit(): void {
    this.assignForm = this.fb.group({
      hospital_id: ['', Validators.required],
      role: ['', Validators.required]
    });

    this.assignForm.get('role')?.valueChanges.pipe(
      debounceTime(200),
      distinctUntilChanged(),
      switchMap(() => this.userService.getHospitalRoles()),
      takeUntil(this.onDestroy)
    ).subscribe({
      next: response => {
        this.roles = response.data || [];
        this.filterRoles(this.roleName);
        if (this.newRoleConfirmed && this.findExactRole(this.roleName)) {
          this.newRoleConfirmed = false;
          this.roleError = 'This role already exists. Select it from the list.';
        }
      },
      error: () => this.roleError = 'Unable to refresh hospital roles.',
    });

    this.loadFormData();
  }

  ngOnDestroy(): void {
    this.onDestroy.next();
    this.onDestroy.complete();
  }

  private loadFormData(): void {
    this.loading = true;
    forkJoin({
      hospitals: this.userService.getHospitalOptions(),
      roles: this.userService.getHospitalRoles(),
      assignments: this.userService.getHospitalAssignments(Number(this.data.userId)),
    }).pipe(
      takeUntil(this.onDestroy),
      finalize(() => this.loading = false)
    ).subscribe({
      next: response => {
        this.hospitals = response.hospitals.data || [];
        this.roles = response.roles.data || [];
        this.filterRoles('');
        this.assignments = response.assignments.data || [];
      },
      error: error => {
        this.uiFeedback.fire({
          title: 'Error',
          text: getApiErrorMessage(error, 'Failed to load hospital assignment options.'),
          icon: 'error',
          confirmButtonColor: '#4690eb'
        });
      }
    });
  }

  get roleName(): string {
    return String(this.assignForm?.get('role')?.value || '');
  }

  get hasExactRoleMatch(): boolean {
    return !!this.findExactRole(this.roleName);
  }

  get canOfferNewRole(): boolean {
    return this.roleName.trim().length > 0 && !this.hasExactRoleMatch;
  }

  get canSubmitAssignment(): boolean {
    return !this.assignForm.invalid && (this.selectedRoleId !== null || this.newRoleConfirmed);
  }

  displayRole(value: HospitalRoleOption | RoleOptionSelection | string | null): string {
    return typeof value === 'string' ? value : value?.name || '';
  }

  onRoleTyped(): void {
    this.selectedRoleId = null;
    this.newRoleConfirmed = false;
    this.roleError = '';
    this.filterRoles(this.roleName);
  }

  selectRole(option: RoleOptionSelection): void {
    this.assignForm.get('role')?.setValue(option.name);
    this.roleError = '';
    if (option.create) {
      this.selectedRoleId = null;
      this.newRoleConfirmed = true;
      return;
    }

    this.selectedRoleId = Number(option.id);
    this.newRoleConfirmed = false;
  }

  submit(): void {
    if (!this.canSubmitAssignment) {
      this.assignForm.markAllAsTouched();
      if (this.hasExactRoleMatch && this.selectedRoleId === null) {
        this.roleError = 'This role already exists. Select it from the list.';
      } else if (this.roleName.trim() && !this.newRoleConfirmed && this.selectedRoleId === null) {
        this.roleError = 'Select an existing role or choose the create option.';
      }
      return;
    }

    this.loading = true;
    this.userService.getHospitalRoles().pipe(
      switchMap(response => {
        this.roles = response.data || [];
        this.filterRoles(this.roleName);
        const exactRole = this.findExactRole(this.roleName);
        if (this.newRoleConfirmed && exactRole) {
          this.newRoleConfirmed = false;
          this.roleError = 'This role now exists. Select it from the list.';
          return EMPTY;
        }

        if (this.selectedRoleId !== null && !this.roles.some(role => role.id === this.selectedRoleId)) {
          this.selectedRoleId = null;
          this.roleError = 'The selected role is no longer available. Select a role again.';
          return EMPTY;
        }

        const payload: Record<string, number | string> = {
          hospital_id: Number(this.assignForm.value.hospital_id),
        };
        if (this.selectedRoleId !== null) {
          payload['hospital_role_id'] = this.selectedRoleId;
        } else {
          payload['new_role'] = this.roleName.trim();
        }
        return this.userService.assignHospitalToUser(Number(this.data.userId), payload);
      }),
      takeUntil(this.onDestroy),
      finalize(() => this.loading = false)
    ).subscribe({
      next: res => {
        this.uiFeedback.fire({
          title: 'Success',
          text: res.message || 'Hospital assigned successfully',
          icon: 'success',
          confirmButtonColor: '#4690eb'
        });
        this.dialogRef.close(true);
      },
      error: err => {
        this.userService.getHospitalRoles().pipe(takeUntil(this.onDestroy)).subscribe(response => {
          this.roles = response.data || [];
          this.filterRoles(this.roleName);
          if (this.findExactRole(this.roleName)) {
            this.newRoleConfirmed = false;
            this.selectedRoleId = null;
            this.roleError = 'This role now exists. Select it from the list.';
          }
        });
        this.uiFeedback.fire({
          title: 'Error',
          text: getApiErrorMessage(err, 'Failed to assign hospital'),
          icon: 'error',
          confirmButtonColor: '#4690eb'
        });
      }
    });
  }

  beginEditAssignment(assignment: any): void {
    this.editingAssignment = assignment;
    this.editHospitalId = Number(assignment.hospital_id);
    this.editRoleId = Number(assignment.hospital_role_id) || null;
  }

  cancelEditAssignment(): void {
    this.editingAssignment = null;
    this.editHospitalId = null;
    this.editRoleId = null;
  }

  saveAssignment(): void {
    if (!this.editingAssignment || !this.editHospitalId || !this.editRoleId || this.loading) {
      return;
    }

    this.loading = true;
    this.userService.updateHospitalAssignment(Number(this.data.userId), {
      current_hospital_id: Number(this.editingAssignment.hospital_id),
      hospital_id: this.editHospitalId,
      hospital_role_id: this.editRoleId,
    }).pipe(
      takeUntil(this.onDestroy),
      finalize(() => this.loading = false)
    ).subscribe({
      next: response => {
        this.uiFeedback.toast(response.message || 'Hospital assignment updated.', 'success');
        this.cancelEditAssignment();
        this.userService.getHospitalAssignments(Number(this.data.userId)).pipe(takeUntil(this.onDestroy)).subscribe(result => {
          this.assignments = result.data || [];
        });
      },
      error: error => this.uiFeedback.error(
        'Unable to update assignment',
        getApiErrorMessage(error, 'The hospital assignment could not be updated.'),
      ),
    });
  }

  private filterRoles(value: string): void {
    const search = this.normalizeRole(value);
    this.filteredRoles = search
      ? this.roles.filter(role => this.normalizeRole(role.name).includes(search))
      : [...this.roles];
  }

  private findExactRole(value: string): HospitalRoleOption | undefined {
    const normalized = this.normalizeRole(value);
    return normalized ? this.roles.find(role => this.normalizeRole(role.name) === normalized) : undefined;
  }

  private normalizeRole(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  }

  close(): void {
    this.dialogRef.close();
  }
}
