import { FormFieldDirective } from '@shared/ui';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { SearchableSelectDirective } from '@shared/ui';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, finalize, takeUntil } from 'rxjs';
import { EmptyStateComponent, FileViewerComponent, FormHeaderComponent, LoadingStateComponent, PageHeaderComponent, SectionCardComponent, StatusBadgeComponent } from '@shared/ui';
import { FeedbackService } from '@shared/services/feedback.service';
import { getApiErrorMessage } from '@shared/utils/api-error';
import { PermissionService } from '../../services/authentication/permission.service';
import { TelemedicineService } from '../../services/telemedicine/telemedicine.service';

@Component({
  selector: 'app-telemedicine',
  standalone: true,
  imports: [
    FormFieldDirective,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    SearchableSelectDirective,
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    RouterLink,
    EmptyStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    FormHeaderComponent,
    SectionCardComponent,
    StatusBadgeComponent,
  ],
  templateUrl: './telemedicine.component.html',
  styleUrl: './telemedicine.component.scss',
})
export class TelemedicineComponent implements OnInit, OnDestroy {
  private readonly destroyed = new Subject<void>();
  private readonly feedback = inject(FeedbackService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);

  requests: any[] = [];
  hospitals: any[] = [];
  coordinators: any[] = [];
  doctors: any[] = [];
  selectedFile: File | null = null;
  loading = false;
  loadingHospitals = false;
  loadingOptions = false;
  errorMessage = '';
  filterSearch = '';
  filterStatus = '';
  patientHistoryId: number | null = null;
  activeScheduleId: number | null = null;
  activeReviewId: number | null = null;
  activeReportId: number | null = null;
  activeDecisionId: number | null = null;

  readonly scheduleForm = this.formBuilder.group({
    hospital_id: [''],
    telemedicine_coordinator_id: [''],
    assigned_doctor_id: [''],
    scheduled_at: ['', Validators.required],
  });
  readonly reviewForm = this.formBuilder.group({
    decision: ['confirm', Validators.required],
    comments: ['', Validators.required],
    scheduled_at: [''],
  });
  readonly reportForm = this.formBuilder.group({
    report_text: [''],
  });
  readonly decisionForm = this.formBuilder.group({
    decision: ['completed_in_zbr', Validators.required],
    comments: ['', Validators.required],
    reason_id: [''],
  });

  constructor(
    public readonly permission: PermissionService,
    private readonly telemedicine: TelemedicineService,
  ) {}

  get allowed(): boolean {
    return this.permission.parmissionMatched(['View Telemedicine', 'View Patient History', 'View History']) || this.hasAnyRole([
      'ROLE ADMIN',
      'ROLE SUPER ADMIN',
      'ROLE SUPERADMIN',
      'ROLE DG',
      'ROLE DIRECTOR GENERAL',
      'ROLE MKURUGENZI TIBA',
      'ROLE BILL VERIFICATION OFFICER',
      'ROLE HOSPITAL USER',
      'ROLE TELEMEDICINE COORDINATOR',
      'ROLE MEDICAL BOARD MEMBER',
    ]) || this.isCoordinatorUser();
  }

  get canSchedule(): boolean {
    return this.permission.parmissionMatched(['Schedule Telemedicine Appointment']) || this.hasAnyRole([
      'ROLE ADMIN',
      'ROLE BILL VERIFICATION OFFICER',
      'ROLE TELEMEDICINE COORDINATOR',
    ]);
  }

  get canReview(): boolean {
    return this.permission.parmissionMatched(['Review Telemedicine Appointment']) || this.hasAnyRole([
      'ROLE ADMIN',
      'ROLE HOSPITAL USER',
      'ROLE TELEMEDICINE COORDINATOR',
    ]);
  }

  get canReport(): boolean {
    return this.permission.parmissionMatched(['Manage Telemedicine Report']) || this.hasAnyRole([
      'ROLE ADMIN',
      'ROLE HOSPITAL USER',
      'ROLE TELEMEDICINE COORDINATOR',
    ]);
  }

  get canDecide(): boolean {
    return this.permission.parmissionMatched(['Record Telemedicine Decision']) || this.hasAnyRole([
      'ROLE ADMIN',
      'ROLE HOSPITAL USER',
    ]);
  }

  ngOnInit(): void {
    if (!this.allowed) return;

    const historyId = Number(this.route.snapshot.queryParamMap.get('patient_histories_id'));
    this.patientHistoryId = Number.isFinite(historyId) && historyId > 0 ? historyId : null;

    this.loadRequests();
    if (this.canSchedule) this.loadHospitals();
  }

  loadRequests(): void {
    this.loading = true;
    this.errorMessage = '';
    this.telemedicine.getRequests({
      page: 1,
      per_page: 50,
      search: this.filterSearch,
      status: this.filterStatus,
      patient_histories_id: this.patientHistoryId || undefined,
    }).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loading = false),
    ).subscribe({
      next: (response) => this.requests = response?.data || [],
      error: (error) => this.errorMessage = getApiErrorMessage(error, 'Unable to load the telemedicine work queue.'),
    });
  }

  loadHospitals(): void {
    this.loadingHospitals = true;
    this.telemedicine.getHospitals().pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loadingHospitals = false),
    ).subscribe({
      next: (response) => this.hospitals = response?.data || [],
      error: (error) => this.errorMessage = getApiErrorMessage(error, 'Unable to load eligible Zanzibar/internal hospitals.'),
    });
  }

  beginSchedule(request: any): void {
    this.activeScheduleId = Number(request.telemedicine_request_id);
    this.activeReviewId = null;
    this.activeReportId = null;
    this.activeDecisionId = null;
    this.coordinators = [];
    this.doctors = [];
    this.scheduleForm.reset({ hospital_id: '', telemedicine_coordinator_id: '', assigned_doctor_id: '', scheduled_at: '' });
  }

  closeActions(): void {
    this.activeScheduleId = null;
    this.activeReviewId = null;
    this.activeReportId = null;
    this.activeDecisionId = null;
  }

  onHospitalSelected(): void {
    const hospitalId = Number(this.scheduleForm.get('hospital_id')?.value);
    this.coordinators = [];
    this.doctors = [];
    this.scheduleForm.patchValue({ telemedicine_coordinator_id: '', assigned_doctor_id: '' });
    if (!hospitalId) return;

    this.loadingOptions = true;
    this.telemedicine.getCoordinators(hospitalId).pipe(takeUntil(this.destroyed)).subscribe({
      next: (response) => this.coordinators = response?.data || [],
      error: () => this.coordinators = [],
    });
    this.telemedicine.getDoctors(hospitalId).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loadingOptions = false),
    ).subscribe({
      next: (response) => this.doctors = response?.data || [],
      error: () => this.doctors = [],
    });
  }

  submitSchedule(request: any): void {
    const isCoordinatorFlow = this.isCoordinatorFlow(request);
    const schedule = this.scheduleForm.getRawValue();
    if (this.scheduleForm.invalid || (!isCoordinatorFlow && (!schedule.hospital_id || !schedule.telemedicine_coordinator_id || !schedule.assigned_doctor_id))) {
      this.scheduleForm.markAllAsTouched();
      if (!isCoordinatorFlow) {
        this.feedback.error('Appointment details required', 'Choose the hospital, coordinator and doctor for this existing request.');
      }
      return;
    }

    const payload = isCoordinatorFlow ? { scheduled_at: schedule.scheduled_at } : schedule;

    this.loading = true;
    this.telemedicine.schedule(Number(request.telemedicine_request_id), payload).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loading = false),
    ).subscribe({
      next: (response) => {
        this.feedback.success('Telemedicine scheduled', response?.message || 'The schedule has been saved and the relevant users have been notified.');
        this.closeActions();
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to schedule appointment', getApiErrorMessage(error, 'The appointment could not be saved.')),
    });
  }

  beginReview(request: any): void {
    this.activeReviewId = Number(request.telemedicine_request_id);
    this.activeScheduleId = null;
    this.activeReportId = null;
    this.activeDecisionId = null;
    this.reviewForm.reset({ decision: 'confirm', comments: '', scheduled_at: '' });
  }

  submitReview(request: any): void {
    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.telemedicine.reviewAppointment(Number(request.telemedicine_request_id), this.reviewForm.getRawValue()).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loading = false),
    ).subscribe({
      next: (response) => {
        this.feedback.success('Appointment review saved', response?.message || 'The appointment workflow was updated.');
        this.closeActions();
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to review appointment', getApiErrorMessage(error, 'The appointment decision could not be saved.')),
    });
  }

  beginReport(request: any): void {
    this.activeReportId = Number(request.telemedicine_request_id);
    this.activeScheduleId = null;
    this.activeReviewId = null;
    this.activeDecisionId = null;
    this.reportForm.reset({ report_text: '' });
    this.selectedFile = null;
  }

  submitReport(request: any): void {
    const reportText = String(this.reportForm.get('report_text')?.value || '').trim();
    if ((this.isCoordinatorFlow(request) && !this.selectedFile) || (!this.isCoordinatorFlow(request) && !reportText && !this.selectedFile)) {
      this.reportForm.markAllAsTouched();
      this.feedback.error('Result file required', this.isCoordinatorFlow(request) ? 'Upload the telemedicine result file. The summary is optional.' : 'Enter the consultation report or choose a report file.');
      return;
    }

    const payload = new FormData();
    if (reportText) payload.append('report_text', reportText);
    if (this.selectedFile) payload.append('report_file', this.selectedFile, this.selectedFile.name);

    this.loading = true;
    this.telemedicine.uploadReport(Number(request.telemedicine_request_id), payload).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loading = false),
    ).subscribe({
      next: (response) => {
        this.feedback.success('Consultation report recorded', response?.message || 'The responsible doctor has been notified.');
        this.closeActions();
        this.selectedFile = null;
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to record report', getApiErrorMessage(error, 'The consultation report could not be saved.')),
    });
  }

  beginDecision(request: any): void {
    this.activeDecisionId = Number(request.telemedicine_request_id);
    this.activeScheduleId = null;
    this.activeReviewId = null;
    this.activeReportId = null;
    this.decisionForm.reset({ decision: 'completed_in_zbr', comments: '', reason_id: '' });
  }

  submitDecision(request: any): void {
    if (this.decisionForm.invalid) {
      this.decisionForm.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.telemedicine.recordDecision(Number(request.telemedicine_request_id), this.decisionForm.getRawValue()).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loading = false),
    ).subscribe({
      next: (response) => {
        this.feedback.success('Clinical decision recorded', response?.message || 'The telemedicine workflow was updated.');
        this.closeActions();
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to record decision', getApiErrorMessage(error, 'The clinical decision could not be saved.')),
    });
  }

  onReportFile(event: Event): void {
    this.selectedFile = (event.target as HTMLInputElement).files?.[0] || null;
  }

  openFile(url: string | null | undefined, fileName = 'telemedicine-document'): void {
    if (!url) return;

    this.telemedicine.getFile(url).pipe(takeUntil(this.destroyed)).subscribe({
      next: (blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const viewer = this.dialog.open(FileViewerComponent, {
          width: 'min(96vw, 1200px)',
          height: 'min(92vh, 860px)',
          maxWidth: '100vw',
          maxHeight: '100vh',
          panelClass: 'file-viewer-dialog',
          data: {
            url: objectUrl,
            fileName,
            title: fileName,
            mimeType: blob.type || this.mimeTypeFor(fileName),
          },
        });
        viewer.afterClosed().subscribe(() => URL.revokeObjectURL(objectUrl));
      },
      error: (error) => this.feedback.error('Unable to open document', getApiErrorMessage(error, `The file ${fileName} could not be opened.`)),
    });
  }

  printFollowUpLetter(request: any): void {
    this.telemedicine.getFollowUpLetter(Number(request.telemedicine_request_id)).pipe(takeUntil(this.destroyed)).subscribe({
      next: (blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const viewer = this.dialog.open(FileViewerComponent, {
          width: 'min(96vw, 1200px)',
          height: 'min(92vh, 860px)',
          maxWidth: '100vw',
          maxHeight: '100vh',
          panelClass: 'file-viewer-dialog',
          data: {
            url: objectUrl,
            fileName: 'telemedicine-follow-up-letter.html',
            title: 'Telemedicine follow-up letter',
            mimeType: blob.type || 'text/html',
          },
        });
        viewer.afterClosed().subscribe(() => URL.revokeObjectURL(objectUrl));
      },
      error: (error) => this.feedback.error('Unable to open follow-up letter', getApiErrorMessage(error, 'The follow-up letter could not be opened.')),
    });
  }

  requestTypeLabel(type: string): string {
    return type === 'new_consultation' ? 'New patient consultation' : 'Existing patient follow-up';
  }

  statusLabel(status: string, request?: any): string {
    const labels: Record<string, string> = {
      registered: 'Registered',
      awaiting_bill_verification: 'Awaiting appointment coordination',
      awaiting_coordinator: 'Awaiting telemedicine coordinator',
      appointment_requested: 'Appointment proposed',
      appointment_confirmed: 'Appointment confirmed',
      report_available: 'Report available',
      returned_to_patient_history: 'Returned to patient history',
      follow_up_complete: 'Hospital follow-up complete',
      referred: 'Referral started',
      closed: 'Completed in ZBR',
      cancelled: 'Cancelled',
    };
    if (status === 'appointment_confirmed' && this.isCoordinatorFlow(request)) return 'Scheduled';
    return labels[status] || status;
  }

  personName(person: any): string {
    return [person?.first_name, person?.middle_name, person?.last_name].filter(Boolean).join(' ') || 'Not assigned';
  }

  private mimeTypeFor(fileName: string): string {
    const extension = fileName.split('.').pop()?.toLowerCase();
    return extension === 'pdf' ? 'application/pdf'
      : ['jpg', 'jpeg', 'png'].includes(extension || '') ? `image/${extension === 'jpg' ? 'jpeg' : extension}`
      : 'application/octet-stream';
  }

  appointment(request: any): any {
    if (request?.latest_appointment) return request.latest_appointment;
    if (!request?.coordinator_scheduled_at) return null;
    return {
      scheduled_at: request.coordinator_scheduled_at,
      hospital: request.requesting_facility || null,
      assigned_doctor: null,
      coordinator: request.telemedicine_coordinator || null,
    };
  }

  isCoordinatorFlow(request: any): boolean {
    return ['patient_history_workflow', 'hospital_follow_up'].includes(request?.origin);
  }

  sourceLabel(request: any): string {
    if (request?.origin === 'hospital_follow_up') return 'Hospital follow-up';
    if (request?.origin === 'patient_history_workflow') return 'Patient-history request';
    return 'Existing workflow';
  }

  canScheduleRequest(request: any): boolean {
    if (this.isCoordinatorFlow(request)) {
      const coordinator = this.isCoordinatorUser() || this.permission.isSuperAdmin();
      return coordinator && ['awaiting_coordinator', 'appointment_confirmed'].includes(request?.status);
    }
    return this.canSchedule && ['registered', 'awaiting_bill_verification', 'appointment_requested'].includes(request?.status);
  }

  canReviewRequest(request: any): boolean {
    return !this.isCoordinatorFlow(request) && this.canReview && !!this.appointment(request) && request?.status === 'appointment_requested';
  }

  canReportRequest(request: any): boolean {
    if (this.isCoordinatorFlow(request)) {
      return (this.isCoordinatorUser() || this.permission.isSuperAdmin())
        && request?.status === 'appointment_confirmed';
    }
    return this.canReport && request?.status === 'appointment_confirmed';
  }

  canDecisionRequest(request: any): boolean {
    return !this.isCoordinatorFlow(request) && this.canDecide && request?.status === 'report_available';
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }

  private hasAnyRole(expected: string[]): boolean {
    const values = [localStorage.getItem('roles'), localStorage.getItem('all_roles')].filter(Boolean) as string[];
    return values.some((stored) => {
      try {
        const parsed = JSON.parse(stored);
        const roles = Array.isArray(parsed) ? parsed : [parsed];
        return roles.some((role: any) => expected.includes(String(typeof role === 'string' ? role : role?.name || '').trim().toUpperCase()));
      } catch {
        return expected.includes(stored.trim().toUpperCase());
      }
    });
  }

  private isCoordinatorUser(): boolean {
    if (this.hasAnyRole(['ROLE TELEMEDICINE COORDINATOR', 'ROLE ADMIN', 'ROLE SUPER ADMIN', 'ROLE SUPERADMIN'])) return true;
    try {
      const hospitalInfo = JSON.parse(localStorage.getItem('hospital_info') || '[]');
      const assignments = Array.isArray(hospitalInfo) ? hospitalInfo : [hospitalInfo];
      return assignments.some((assignment: any) => String(assignment?.hospital_role || '').toLowerCase().includes('coordinator'));
    } catch {
      return false;
    }
  }
}
