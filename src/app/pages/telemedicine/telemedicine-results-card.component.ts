import { CommonModule } from '@angular/common';
import { Component, DestroyRef, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TableLoad } from '@shared/utils/table-load';
import { FeedbackService } from '@shared/services/feedback.service';
import { FileViewerComponent } from '@shared/ui';
import { getApiErrorMessage } from '@shared/utils/api-error';
import { TelemedicineService } from '../../services/telemedicine/telemedicine.service';

@Component({
  selector: 'app-telemedicine-results-card',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule],
  templateUrl: './telemedicine-results-card.component.html',
  styleUrl: './telemedicine-results-card.component.scss',
})
export class TelemedicineResultsCardComponent implements OnChanges {
  @Input() patientHistoryId: number | string | null | undefined;

  readonly load = new TableLoad();
  request: any | null = null;

  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly feedback = inject(FeedbackService);
  private readonly telemedicine = inject(TelemedicineService);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['patientHistoryId']) {
      this.loadRequest();
    }
  }

  get visible(): boolean {
    return !!this.request || this.load.loading || !!this.load.error;
  }

  get report(): any | null {
    return this.request?.latest_report || this.request?.latestReport || null;
  }

  get appointmentDate(): string | null {
    return this.request?.coordinator_scheduled_at
      || this.request?.latest_appointment?.scheduled_at
      || this.request?.latestAppointment?.scheduled_at
      || null;
  }

  statusLabel(status: string | null | undefined): string {
    return String(status || 'unknown')
      .split('_')
      .map((word) => word ? word[0].toUpperCase() + word.slice(1) : '')
      .join(' ');
  }

  refresh(): void {
    this.loadRequest();
  }

  openReportFile(): void {
    const fileUrl = this.report?.file_url || this.report?.fileUrl;
    if (!fileUrl) return;

    const fileName = this.report?.original_name || 'telemedicine-result';
    this.telemedicine.getFile(fileUrl).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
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
        viewer.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => URL.revokeObjectURL(objectUrl));
      },
      error: (error: unknown) => this.feedback.error(
        'Unable to open telemedicine result',
        getApiErrorMessage(error, 'The telemedicine result file could not be opened.'),
      ),
    });
  }

  private loadRequest(): void {
    const historyId = Number(this.patientHistoryId);
    this.request = null;
    this.load.error = '';

    if (!Number.isFinite(historyId) || historyId < 1) return;

    this.telemedicine.getRequests({
      page: 1,
      per_page: 1,
      patient_histories_id: historyId,
    }).pipe(
      this.load.latest(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response: any) => {
        this.request = response?.data?.[0] || null;
      },
      error: (error: any) => {
        // Pages that show a referral may be available without telemedicine
        // permission. The API still enforces access; hide that scoped result.
        if ([403, 404].includes(Number(error?.status))) {
          this.load.error = '';
          return;
        }
        this.load.error = getApiErrorMessage(error, 'Telemedicine results could not be loaded.');
      },
    });
  }

  private mimeTypeFor(fileName: string): string {
    const extension = fileName.split('.').pop()?.toLowerCase();
    if (extension === 'pdf') return 'application/pdf';
    if (['jpg', 'jpeg'].includes(extension || '')) return 'image/jpeg';
    if (extension === 'png') return 'image/png';
    return 'application/octet-stream';
  }
}
