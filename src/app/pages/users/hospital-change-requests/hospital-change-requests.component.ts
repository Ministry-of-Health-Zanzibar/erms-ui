import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { finalize } from 'rxjs';
import { FormFieldDirective, FormHeaderComponent, LoadingStateComponent } from '@shared/ui';
import { FeedbackService } from '@shared/services/feedback.service';
import { getApiErrorMessage } from '@shared/utils/api-error';
import { UserService } from '../../../services/users/user.service';

@Component({
  selector: 'app-hospital-change-requests',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    FormFieldDirective,
    FormHeaderComponent,
    LoadingStateComponent,
  ],
  templateUrl: './hospital-change-requests.component.html',
})
export class HospitalChangeRequestsComponent implements OnInit {
  private readonly uiFeedback = inject(FeedbackService);
  requests: any[] = [];
  loading = true;
  updatingId: number | null = null;

  constructor(
    private readonly userService: UserService,
    public readonly dialogRef: MatDialogRef<HospitalChangeRequestsComponent>,
  ) {}

  ngOnInit(): void {
    this.loadRequests();
  }

  loadRequests(): void {
    this.loading = true;
    this.userService.getHospitalChangeRequests().pipe(
      finalize(() => this.loading = false),
    ).subscribe({
      next: response => this.requests = response.data || [],
      error: error => this.uiFeedback.error(
        'Unable to load hospital requests',
        getApiErrorMessage(error, 'Hospital change requests could not be loaded.'),
      ),
    });
  }

  review(request: any, status: 'approved' | 'rejected'): void {
    if (this.updatingId !== null) {
      return;
    }

    this.updatingId = Number(request.id);
    this.userService.reviewHospitalChangeRequest(Number(request.id), {
      status,
      review_note: request.review_note || undefined,
    }).pipe(
      finalize(() => this.updatingId = null),
    ).subscribe({
      next: response => {
        request.status = response.data.status;
        request.reviewed_at = response.data.reviewed_at;
        request.reviewed_by_name = response.data.reviewed_by_name;
        request.review_note = response.data.review_note;
        this.uiFeedback.toast(response.message || `Request ${status}.`, 'success');
      },
      error: error => this.uiFeedback.error(
        'Unable to review request',
        getApiErrorMessage(error, 'The hospital change request could not be reviewed.'),
      ),
    });
  }
}
