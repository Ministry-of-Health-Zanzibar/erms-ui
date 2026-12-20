import { TableLoad } from '@shared/utils/table-load';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CommonModule, formatDate } from '@angular/common';
import { Component, OnDestroy, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink, RouterOutlet } from '@angular/router';
import { Subject, distinctUntilChanged, finalize, map, takeUntil } from 'rxjs';
import { FormFieldDirective, SearchableSelectDirective, EmptyStateComponent, FileViewerComponent, FormHeaderComponent, LoadingStateComponent, PageHeaderComponent, SectionCardComponent, StatusBadgeComponent } from '@shared/ui';
import { FeedbackService } from '@shared/services/feedback.service';
import { getApiErrorMessage } from '@shared/utils/api-error';
import { PermissionService } from '../../services/authentication/permission.service';
import { TelemedicineHistory, TelemedicineService } from '../../services/telemedicine/telemedicine.service';

type QueueAction = 'details' | 'schedule' | 'review' | 'report' | 'decision' | 'followUp';

@Component({
  selector: 'app-telemedicine',
  standalone: true,
  imports: [
    RouterOutlet,
    FormFieldDirective,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    SearchableSelectDirective,
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatPaginatorModule,
    MatTooltipModule,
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
  @ViewChild('workflowDialog') private workflowDialog!: TemplateRef<unknown>;
  private actionDialog?: MatDialogRef<unknown>;
  caseHistory: TelemedicineHistory | null = null;
  historyError = '';
  loadingHistory = false;
  loadingPdf = false;
  readonly queue = new TableLoad();
  page = 1;
  pageSize = 25;
  total = 0;
  saving = false;
  currentSchedule = '';
  loadingHospitals = false;
  loadingOptions = false;
  hospitalError = '';
  filterSearch = '';
  filterStatus = '';
  patientHistoryId: number | null = null;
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

    this.route.queryParamMap.pipe(
      map(params => Number(params.get('patient_histories_id'))),
      distinctUntilChanged(),
      takeUntil(this.destroyed),
    ).subscribe(historyId => {
      this.patientHistoryId = Number.isFinite(historyId) && historyId > 0 ? historyId : null;
      this.loadRequests(1);
    });
  }

  loadRequests(page = this.page): void {
    this.page = page;
    this.telemedicine.getRequests({
      page,
      per_page: this.pageSize,
      search: this.filterSearch,
      status: this.filterStatus,
      patient_histories_id: this.patientHistoryId || undefined,
    }).pipe(
      this.queue.latest(),
      takeUntil(this.destroyed),
    ).subscribe({
      next: (response) => {
        this.requests = response?.data || [];
        this.total = response?.meta?.total ?? this.requests.length;
      },
      error: (error) => this.queue.error = getApiErrorMessage(error, 'Unable to load the telemedicine work queue.'),
    });
  }

  loadHospitals(): void {
    this.hospitalError = '';
    this.loadingHospitals = true;
    this.telemedicine.getHospitals().pipe(
      takeUntil(this.destroyed),
      finalize(() => this.loadingHospitals = false),
    ).subscribe({
      next: (response) => this.hospitals = response?.data || [],
      error: (error) => this.hospitalError = getApiErrorMessage(error, 'Unable to load eligible Zanzibar/internal hospitals.'),
    });
  }

  openAction(request: any, action: QueueAction): void {
    const titles: Record<QueueAction, string> = {
      details: 'Request details',
      schedule: this.appointment(request) ? 'Reschedule appointment' : 'Schedule appointment',
      review: 'Doctor appointment review',
      report: request.latest_report ? 'Edit result' : this.isCoordinatorFlow(request) ? 'Telemedicine result' : 'Consultation report',
      decision: 'Doctor’s clinical decision',
      followUp: 'Telemedicine follow-up',
    };
    if (action === 'schedule') {
      this.coordinators = [];
      this.doctors = [];
      const appointment = this.appointment(request);
      this.currentSchedule = appointment?.scheduled_at
        ? formatDate(appointment.scheduled_at, "yyyy-MM-dd'T'HH:mm", 'en-US', '+0300')
        : '';
      this.scheduleForm.reset({
        hospital_id: String(appointment?.hospital_id ?? ''),
        telemedicine_coordinator_id: String(appointment?.telemedicine_coordinator_id ?? ''),
        assigned_doctor_id: String(appointment?.assigned_doctor_id ?? ''),
        scheduled_at: this.currentSchedule,
      });
      if (!this.isCoordinatorFlow(request)) {
        if (!this.hospitals.length) this.loadHospitals();
        if (appointment?.hospital_id) this.onHospitalSelected(true);
      }
    } else if (action === 'review') {
      this.reviewForm.reset({ decision: 'confirm', comments: '', scheduled_at: '' });
    } else if (action === 'report') {
      this.reportForm.reset({ report_text: request.latest_report?.report_text ?? '' });
      this.selectedFile = null;
    } else if (action === 'decision') {
      this.decisionForm.reset({ decision: 'completed_in_zbr', comments: '', reason_id: '' });
    }

    this.actionDialog = this.dialog.open(this.workflowDialog, {
      data: { request, action, title: titles[action] },
      ariaLabel: titles[action],
      width: action === 'schedule' && this.isCoordinatorFlow(request) ? '480px' : '760px',
      maxWidth: 'calc(100vw - 2rem)',
      maxHeight: '90vh',
      autoFocus: 'first-heading',
    });
    this.caseHistory = null;
    this.historyError = '';
    if (action === 'details' && request.patient_histories_id && (this.isCoordinatorUser() || this.permission.isSuperAdmin())) {
      this.loadCaseHistory(request.telemedicine_request_id);
    }
  }

  loadCaseHistory(id: number): void {
    this.loadingHistory = true;
    this.historyError = '';
    this.telemedicine.getCaseHistory(id).pipe(
      takeUntil(this.actionDialog!.beforeClosed()),
      finalize(() => this.loadingHistory = false),
    ).subscribe({
      next: response => this.caseHistory = response.data,
      error: () => this.historyError = 'Unable to load this patient history.',
    });
  }

  openCasePdf(id: number): void {
    this.loadingPdf = true;
    this.telemedicine.getCasePdf(id).pipe(
      takeUntil(this.actionDialog!.beforeClosed()),
      finalize(() => this.loadingPdf = false),
    ).subscribe({
      next: blob => this.viewDocument(blob, `telemedicine-${id}.pdf`),
      error: error => this.feedback.error('Unable to open combined PDF', error.status === 422
        ? 'Check the source documents for damaged or password-protected files.'
        : 'The patient documents could not be loaded.'),
    });
  }

  closeActions(): void {
    this.actionDialog?.close();
  }

  private setSaving(saving: boolean): void {
    this.saving = saving;
    if (this.actionDialog) this.actionDialog.disableClose = saving;
  }

  savingLabel(action: QueueAction): string {
    switch (action) {
      case 'schedule': return this.currentSchedule ? 'Rescheduling appointment…' : 'Scheduling appointment…';
      case 'report': return this.selectedFile ? 'Uploading result…' : 'Saving result…';
      case 'review': return 'Saving review…';
      default: return 'Saving decision…';
    }
  }

  onHospitalSelected(keepAssignments = false): void {
    const hospitalId = Number(this.scheduleForm.get('hospital_id')?.value);
    this.coordinators = [];
    this.doctors = [];
    if (!keepAssignments) this.scheduleForm.patchValue({ telemedicine_coordinator_id: '', assigned_doctor_id: '' });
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
    if (this.saving || this.scheduleUnchanged(request)) return;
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

    this.setSaving(true);
    this.telemedicine.schedule(Number(request.telemedicine_request_id), payload).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.setSaving(false)),
    ).subscribe({
      next: (response) => {
        this.feedback.success(this.currentSchedule ? 'Telemedicine rescheduled' : 'Telemedicine scheduled', response?.message || 'The schedule has been saved.');
        this.closeActions();
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to schedule appointment', getApiErrorMessage(error, 'The appointment could not be saved.')),
    });
  }

  submitReview(request: any): void {
    if (this.saving) return;
    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      return;
    }

    this.setSaving(true);
    this.telemedicine.reviewAppointment(Number(request.telemedicine_request_id), this.reviewForm.getRawValue()).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.setSaving(false)),
    ).subscribe({
      next: (response) => {
        this.feedback.success('Appointment review saved', response?.message || 'The appointment workflow was updated.');
        this.closeActions();
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to review appointment', getApiErrorMessage(error, 'The appointment decision could not be saved.')),
    });
  }

  submitReport(request: any): void {
    const report = request.latest_report;
    if (this.saving || (report && !request.can_edit_report)) return;
    const reportText = String(this.reportForm.get('report_text')?.value || '').trim();
    if (!this.selectedFile && !report?.file_url && (this.isCoordinatorFlow(request) || !reportText)) {
      this.reportForm.markAllAsTouched();
      this.feedback.error('Result file required', this.isCoordinatorFlow(request) ? 'Upload the telemedicine result file. The summary is optional.' : 'Enter the consultation report or choose a report file.');
      return;
    }

    const payload = new FormData();
    if (reportText || report) payload.append('report_text', reportText);
    if (this.selectedFile) payload.append('report_file', this.selectedFile, this.selectedFile.name);

    this.setSaving(true);
    const save = report
      ? this.telemedicine.updateReport(request.telemedicine_request_id, report.telemedicine_report_id, payload)
      : this.telemedicine.uploadReport(request.telemedicine_request_id, payload);
    save.pipe(
      takeUntil(this.destroyed),
      finalize(() => this.setSaving(false)),
    ).subscribe({
      next: (response) => {
        this.feedback.success(report ? 'Result updated' : 'Consultation report recorded', response?.message || 'The result has been saved.');
        this.closeActions();
        this.selectedFile = null;
        this.loadRequests();
      },
      error: (error) => this.feedback.error('Unable to record report', getApiErrorMessage(error, 'The consultation report could not be saved.')),
    });
  }

  submitDecision(request: any): void {
    if (this.saving) return;
    if (this.decisionForm.invalid) {
      this.decisionForm.markAllAsTouched();
      return;
    }

    this.setSaving(true);
    this.telemedicine.recordDecision(Number(request.telemedicine_request_id), this.decisionForm.getRawValue()).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.setSaving(false)),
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
      next: blob => this.viewDocument(blob, fileName),
      error: (error) => this.feedback.error('Unable to open document', getApiErrorMessage(error, `The file ${fileName} could not be opened.`)),
    });
  }

  private viewDocument(blob: Blob, fileName: string): void {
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

  // Patient-history requests can be stored as follow_up even before their first appointment.
  stage(request: any): string {
    if (request.status === 'cancelled') return 'Cancelled';
    if (!this.appointment(request)?.scheduled_at) return 'New';
    if (request.latest_report) return 'Existing';
    return request.status === 'appointment_requested' ? 'Proposed' : 'Scheduled';
  }

  canFollowUp(request: any): boolean {
    return this.stage(request) === 'Existing' && this.isCoordinatorUser();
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
    if (!request?.coordinator_scheduled_at) return request?.latest_appointment || null;
    return {
      scheduled_at: request.coordinator_scheduled_at,
      hospital: request.requesting_facility || null,
      assigned_doctor: null,
      coordinator: request.telemedicine_coordinator || null,
    };
  }

  scheduleUnchanged(request: any): boolean {
    return !!this.currentSchedule && request.status === 'appointment_confirmed'
      && this.scheduleForm.controls.scheduled_at.value === this.currentSchedule;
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
    if (request?.latest_report) return false;
    if (this.isCoordinatorFlow(request)) {
      const coordinator = this.isCoordinatorUser() || this.permission.isSuperAdmin();
      return coordinator && ['awaiting_coordinator', 'appointment_confirmed'].includes(request?.status);
    }
    return this.canSchedule && ['registered', 'awaiting_bill_verification', 'appointment_requested', 'appointment_confirmed'].includes(request?.status);
  }

  canReviewRequest(request: any): boolean {
    return !this.isCoordinatorFlow(request) && this.canReview && !!this.appointment(request) && request?.status === 'appointment_requested';
  }

  canReportRequest(request: any): boolean {
    if (request?.latest_report) return request.can_edit_report === true;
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
    this.closeActions();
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
