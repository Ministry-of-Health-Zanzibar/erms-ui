import { TableLoad } from '@shared/utils/table-load';
import { inject, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { FeedbackService } from '@shared/services/feedback.service';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { PartientService } from '../../../services/partient/partient.service';
import { environment } from '../../../../environments/environment.prod';
import { AddmedicalhistoryComponent } from '../addmedicalhistory/addmedicalhistory.component';
import { ForwarddialogComponent } from '../forwarddialog/forwarddialog.component';
import { TelemedicineRoutingDialogComponent } from '../telemedicine-routing-dialog/telemedicine-routing-dialog.component';
import { ConversationModalComponent } from '../../referrals/conversation-modal/conversation-modal.component';
import { MkurugenziConversationComponent } from '../../referrals/mkurugenzi-conversation/mkurugenzi-conversation.component';
import { ConversationService } from '../../../services/conversation.service';
import { TelemedicineService } from '../../../services/telemedicine/telemedicine.service';
import { TableRegionComponent, FileViewerComponent } from '@shared/ui';
import { PermissionService } from '../../../services/authentication/permission.service';
import { WorkflowUndoDialogComponent } from './workflow-undo-dialog.component';
import { TelemedicineResultsCardComponent } from '../../telemedicine/telemedicine-results-card.component';


@Component({
  selector: 'app-viewpatientfromhospitalbyid',
  standalone: true,
  imports: [
    TableRegionComponent,CommonModule, MatIconModule, MatButtonModule, RouterLink, TelemedicineResultsCardComponent],
  templateUrl: './viewpatientfromhospitalbyid.component.html',
  styleUrl: './viewpatientfromhospitalbyid.component.scss'
})
export class ViewpatientfromhospitalbyidComponent implements OnInit {
  readonly tableLoad = new TableLoad();

  refreshTable(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.fetchPatientHistory(Number(id));
  }

  private readonly uiFeedback = inject(FeedbackService);
  public documentUrl = environment.fileUrl;
  public loading = false;
  medicalHistory: any = null;
  workflowEvents: any[] = [];
  workflowLoading = false;
  workflowError = false;

  constructor(
    private route: ActivatedRoute,
    private patientService: PartientService,
    private dialog: MatDialog,
    private conversationService: ConversationService,
    private telemedicineService: TelemedicineService,
    public permission: PermissionService,

    private http: HttpClient
  ) {}

  ngOnInit(): void {
  this.route.paramMap.subscribe((params) => {
  const id = params.get('id');
  // console.log('Route ID:', id);
  if (id) {
    this.fetchPatientHistory(+id);
  }
});

  }

  private fetchPatientHistory(id: number) {
    this.loading = true;
    this.patientService.getPartientById(id).pipe(this.tableLoad.latest()).subscribe({
      next: (response: any) => {
        this.loading = false;
        if (response?.data) {
          this.medicalHistory = response.data;
          this.loadWorkflowEvents();
        } else {
          this.uiFeedback.fire('Error', 'No medical history found', 'error');
        }
      },
      error: (error) => {
        this.loading = false;
        console.error('Error fetching history:', error);
        this.uiFeedback.fire('Error', 'Failed to fetch patient history', 'error');
      },
    });
  }

  get canViewWorkflowHistory(): boolean {
    return this.permission.parmissionMatched(['Undo Patient History Workflow']);
  }

  get canRouteTelemedicine(): boolean {
    return this.permission.parmissionMatched(['Approve Patient History'])
      || this.permission.hasAnyStoredRole([
        'ROLE HOSPITAL USER',
        'ROLE MKURUGENZI TIBA',
        'ROLE DG',
        'ROLE DIRECTOR GENERAL',
        'ROLE MEDICAL BOARD MEMBER',
        'ROLE ADMIN',
        'ROLE SUPER ADMIN',
        'ROLE SUPERADMIN',
        'ROLE SUPERVISOR',
      ]);
  }

  get canViewTelemedicine(): boolean {
    return this.permission.parmissionMatched(['View Telemedicine', 'View Patient History', 'View History', 'View Referral'])
      || this.permission.hasAnyStoredRole([
        'ROLE ADMIN',
        'ROLE SUPER ADMIN',
        'ROLE SUPERADMIN',
        'ROLE HOSPITAL USER',
        'ROLE MKURUGENZI TIBA',
        'ROLE DG',
        'ROLE DIRECTOR GENERAL',
        'ROLE MEDICAL BOARD MEMBER',
        'ROLE TELEMEDICINE COORDINATOR',
        'ROLE SUPERVISOR',
      ])
      || this.hasHospitalCoordinatorRole();
  }

  get hasTelemedicineRequest(): boolean {
    return !!this.medicalHistory?.telemedicine_workflow?.telemedicine_request_id;
  }

  get canStartHospitalFollowUp(): boolean {
    return this.permission.hasAnyStoredRole(['ROLE TELEMEDICINE COORDINATOR', 'ROLE ADMIN', 'ROLE SUPER ADMIN', 'ROLE SUPERADMIN'])
      || this.hasHospitalCoordinatorRole();
  }

  get telemedicineBlocksDgForward(): boolean {
    return this.medicalHistory?.telemedicine_workflow?.blocks_dg_forward === true;
  }

  private hasHospitalCoordinatorRole(): boolean {
    try {
      const stored = JSON.parse(localStorage.getItem('hospital_info') || '[]');
      const assignments = Array.isArray(stored) ? stored : [stored];
      return assignments.some((assignment: any) => String(assignment?.hospital_role || '').toLowerCase().includes('coordinator'));
    } catch {
      return false;
    }
  }

  loadWorkflowEvents(): void {
    if (!this.medicalHistory?.patient_histories_id || !this.canViewWorkflowHistory) {
      return;
    }

    this.workflowLoading = true;
    this.workflowError = false;
    this.patientService.getWorkflowEvents(this.medicalHistory.patient_histories_id, {
      page: 1,
      per_page: 50,
    }).subscribe({
      next: (response: any) => {
        this.workflowEvents = response?.data || [];
        this.workflowLoading = false;
      },
      error: () => {
        this.workflowEvents = [];
        this.workflowError = true;
        this.workflowLoading = false;
      },
    });
  }

  canUndoEvent(event: any): boolean {
    const latestActive = this.workflowEvents.find((item) => !item.undone_at);
    return this.canViewWorkflowHistory
      && !event?.undone_at
      && event?.action !== 'confirmed_hospital_changed'
      && latestActive?.id === event?.id;
  }

  actorName(event: any): string {
    const actor = event?.actor;
    return actor
      ? [actor.first_name, actor.middle_name, actor.last_name].filter(Boolean).join(' ') || actor.email
      : 'System';
  }

  undoWorkflowEvent(event: any): void {
    if (!this.canUndoEvent(event)) {
      return;
    }

    const dialogRef = this.dialog.open(WorkflowUndoDialogComponent, {
      width: 'min(560px, calc(100vw - 32px))',
      maxWidth: 'calc(100vw - 32px)',
      panelClass: 'workflow-undo-dialog-panel',
      disableClose: true,
      autoFocus: false,
      data: event,
    });

    dialogRef.afterClosed().subscribe((result: { reason: string } | undefined) => {
      if (!result?.reason) {
        return;
      }

      this.workflowLoading = true;
      this.patientService.undoWorkflowEvent(event.id, result.reason).subscribe({
        next: () => {
          this.uiFeedback.success(
            'Workflow transition undone',
            'The patient history and related records were restored.',
          );
          this.reloadData();
        },
        error: (error) => {
          this.workflowLoading = false;
          this.uiFeedback.error(
            'Undo failed',
            error?.error?.message || 'The transition could not be safely undone.',
          );
        },
      });
    });
  }

  viewPDF(filePath: string) {
    if (!filePath) {
      return;
    }

    const title = 'Patient supporting document';

    this.dialog.open(FileViewerComponent, {
      data: {
        url: this.buildDocumentUrl(filePath),
        title,
      },
      width: 'min(96vw, 1200px)',
      height: 'min(92vh, 860px)',
      maxWidth: '100vw',
      maxHeight: '100vh',
      panelClass: 'file-viewer-dialog',
      autoFocus: false,
      restoreFocus: true,
      ariaLabel: title,
    });
  }

  private buildDocumentUrl(filePath: string): string {
    if (/^(https?:|blob:|data:)/i.test(filePath)) {
      return filePath;
    }

    return this.documentUrl.replace(/\/$/, '') + '/' + filePath.replace(/^\//, '');
  }

forwardStatus() {
  if (!this.medicalHistory) {
    this.uiFeedback.fire('Error', 'Patient record not loaded yet.', 'error');
    return;
  }

  const id =
    this.medicalHistory.patient_histories_id ||
    this.medicalHistory.id ||
    this.medicalHistory.medical_id ||
    this.medicalHistory.patient_id;

  if (!id) {
    this.uiFeedback.fire('Error', 'Record ID not found. Please reload the page.', 'error');
    return;
  }

  if (this.medicalHistory.status !== 'pending') {
    this.uiFeedback.fire(
      'Info',
      `Status is already "${this.medicalHistory.status}".`,
      'info'
    );
    return;
  }

  this.loading = true;
  const payload = { status: 'reviewed' };

  this.patientService.updateStatus(id, payload).subscribe({
    next: (res: any) => {
      this.loading = false;

      // ✅ FIXED: Check "success"
      if (res.success === true) {
        this.uiFeedback.fire({
          title: 'Forwarded Successfully',
          text: res.message || 'Status updated.',
          icon: 'success',
          confirmButtonColor: '#4690eb',
        });

        this.fetchPatientHistory(id); // refresh
      } else {
        this.uiFeedback.fire({
          title: 'Error',
          text: res.message || 'Failed to update record.',
          icon: 'error',
          confirmButtonColor: '#4690eb',
        });
      }
    },
    error: (err) => {
      this.loading = false;
      console.error('Error forwarding status:', err);
      this.uiFeedback.fire(
        'Error',
        err.error?.message || 'Something went wrong.',
        'error'
      );
    },
  });
}

//fowfard from requsted

openForwardDialog() {
  const dialogRef = this.dialog.open(ForwarddialogComponent, {
    width: '520px',
    maxWidth: 'calc(100vw - 32px)',
    disableClose: true
  });

  dialogRef.afterClosed().subscribe(result => {
    if (result) {
      this.forwardToRequestedStatus(result);
    }
  });
}

  openTelemedicineRoutingDialog(mode: 'patient_history_workflow' | 'hospital_follow_up' = 'patient_history_workflow'): void {
  const dialogRef = this.dialog.open(TelemedicineRoutingDialogComponent, {
    width: '520px',
    maxWidth: 'calc(100vw - 32px)',
    disableClose: true,
    data: {
      patientName: this.medicalHistory?.patient?.name,
        mode,
    },
  });

  dialogRef.afterClosed().subscribe((result) => {
    if (result) {
      this.createTelemedicineRequest(result);
    }
  });
}

private createTelemedicineRequest(data: {
  telemedicine_reason?: string;
  origin: 'patient_history_workflow' | 'hospital_follow_up';
  hospital_report_text?: string;
  next_appointment_date?: string;
  hospital_report_file?: File | null;
}): void {
  const historyId = Number(this.medicalHistory?.patient_histories_id);
  const patientId = Number(this.medicalHistory?.patient_id || this.medicalHistory?.patient?.patient_id);

  if (!historyId || !patientId) {
    this.uiFeedback.error('Telemedicine request failed', 'The patient history is missing a valid patient reference.');
    return;
  }

  const payload = new FormData();
  payload.append('origin', data.origin);
  // Keep the request classification internally; users of this workflow do not choose a type.
  payload.append('request_type', 'follow_up');
  payload.append('patient_id', String(patientId));
  payload.append('patient_histories_id', String(historyId));
  if (data.telemedicine_reason) payload.append('reason', data.telemedicine_reason);
  if (data.hospital_report_text) payload.append('hospital_report_text', data.hospital_report_text);
  if (data.next_appointment_date) payload.append('next_appointment_date', data.next_appointment_date);
  if (data.hospital_report_file) payload.append('hospital_report_file', data.hospital_report_file, data.hospital_report_file.name);

  this.loading = true;
  this.telemedicineService.createRequest(payload).subscribe({
    next: (response: any) => {
      this.loading = false;
      this.uiFeedback.success(
        'Telemedicine request submitted',
        response?.message || 'The telemedicine request has been sent to the coordinators.',
      );
      this.reloadData();
    },
    error: (error: any) => {
      this.loading = false;
      const message = error?.error?.message || 'The telemedicine request could not be submitted.';
      this.uiFeedback.error('Telemedicine request failed', message);
    },
  });
}


openViewEditDialog() {
  const patientHistoryId = this.medicalHistory?.patient_histories_id;

  this.conversationService
    .getMkurugenziComments(patientHistoryId)
    .subscribe((res: any) => {

      const dialogRef = this.dialog.open(ForwarddialogComponent, {
        width: '520px',
        maxWidth: 'calc(100vw - 32px)',
        disableClose: true,
        data: {
          editMode: true,
          comment: res?.data?.mkurugenzi_tiba_comments || ''
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.forwardToRequestedStatus(result); // ✅ reuse + refresh inside
        }
      });

    });
}
reloadData() {
  const id = this.medicalHistory?.patient_histories_id;
  if (id) {
    this.fetchPatientHistory(id);
  }
}

forwardToRequestedStatus(data: any) {
  const patientHistoryId = this.medicalHistory.patient_histories_id;

  this.loading = true;

  this.patientService.forwardToDG(patientHistoryId, data).subscribe({
    next: (res) => {
      this.loading = false;

      this.uiFeedback.fire({
        icon: 'success',
        title: 'Success!',
        text: res?.message || 'Forwarded successfully!',
        showConfirmButton: false,
        timer: 2000
      });

      // console.log("Forwarded successfully", res);

      // ✅ ✅ REFRESH HERE (CORRECT PLACE)
      this.reloadData();
    },

    error: (err) => {
      this.loading = false;

      const errorMessage =
        err?.error?.errors
          ? Object.values(err.error.errors).join('\n')
          : 'Failed to forward. Please try again.';

      this.uiFeedback.fire({
        icon: 'error',
        title: 'Error!',
        html: errorMessage.replace(/\n/g, '<br>'),
        confirmButtonText: 'OK'
      });

      console.error("Error forwarding", err);
    }
  });
}





  openAddMedicalHistory(patient: any) {
    const config = new MatDialogConfig();
    config.disableClose = false;
    config.role = 'dialog';
    config.maxWidth = '100vw';
    config.maxHeight = '98vh';
    config.panelClass = 'full-screen-modal';
    config.data = patient;

    const dialogRef = this.dialog.open(AddmedicalhistoryComponent, config);
    dialogRef.afterClosed().subscribe((result) => {
      if (result && result.success) {
        this.uiFeedback.fire({
          title: 'Medical History Added',
          text: 'The patient medical history was saved successfully!',
          icon: 'success',
          confirmButtonColor: '#4690eb',
        });
      }
    });
  }

  openConversationModal(patientHistoryId: number) {
  this.dialog.open(ConversationModalComponent, {
    width: 'min(960px, 94vw)',
    maxWidth: '94vw',
    data: { patientHistoryId }
  });
}

openReplyModal(patientHistoryId: number) {
  this.dialog.open(MkurugenziConversationComponent, {
    width: 'min(960px, 94vw)',
    maxWidth: '94vw',
    data: { patientHistoryId }
  });
}
}
