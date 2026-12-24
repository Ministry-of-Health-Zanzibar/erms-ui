import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, Input, OnChanges, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Subscription, finalize } from 'rxjs';
import { FileViewerComponent } from '@shared/ui';
import { FeedbackService } from '@shared/services/feedback.service';
import { environment } from '../../../environments/environment.prod';

interface HistoryDocument {
  key: string;
  label: string;
  available: boolean;
}

@Component({
  selector: 'app-history-documents',
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (!editPatientId) {
      <div class="heading">
        <strong>Patient history documents</strong>
        @if (documents.length > 1 && allAvailable) {
          <button mat-stroked-button type="button" [disabled]="!!loading"
                  (click)="preview('combined', 'Combined patient documents')">
            <mat-icon>picture_as_pdf</mat-icon>
            {{ loading === 'combined' ? 'Preparing PDF…' : 'View combined PDF' }}
          </button>
        }
      </div>
    }
    @for (file of documents; track file.key) {
      <div [class.document]="!editPatientId">
        @if (!editPatientId) {
          <span><mat-icon>description</mat-icon>{{ file.label }}</span>
        }
        @if (file.available) {
          <button mat-button type="button" [disabled]="!!loading" [attr.aria-label]="'Preview ' + file.label"
                  (click)="preview(file.key, file.label)">
            <mat-icon>visibility</mat-icon>{{ loading === file.key ? 'Opening…' : editPatientId ? 'Preview saved file' : 'Preview' }}
          </button>
        } @else {
          <small>File unavailable</small>
        }
      </div>
    } @empty {
      <small>No files attached</small>
    }
  `,
  styles: [`
    :host { display: grid; width: 100%; min-width: 0; gap: .45rem; color: var(--rms-text); font-size: .8125rem; }
    .heading, .document, span { display: flex; align-items: center; gap: .5rem; }
    .heading, .document { justify-content: space-between; flex-wrap: wrap; }
    .document { border-top: 1px solid var(--rms-border); padding-top: .35rem; }
    small, span mat-icon { color: var(--rms-text-muted); }
    span mat-icon { font-size: 1.125rem; width: 1.125rem; height: 1.125rem; }
  `],
})
export class HistoryDocumentsComponent implements OnChanges {
  @Input({required: true}) documents!: HistoryDocument[];
  @Input({required: true}) recordId!: number;
  @Input() editPatientId?: number;
  @Input() referralType?: 'referral' | 'history';
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(MatDialog);
  private readonly feedback = inject(FeedbackService);
  private readonly destroyRef = inject(DestroyRef);
  private pending?: Subscription;
  loading = '';

  get allAvailable(): boolean {
    return this.documents.every(file => file.available);
  }

  ngOnChanges(): void {
    this.pending?.unsubscribe();
  }

  preview(key: string, title: string): void {
    if (this.loading || !this.recordId) return;
    this.loading = key;
    const resource = this.referralType ? 'referrals' : 'patient-histories';
    const url = this.editPatientId
      ? `${environment.baseUrl}patients/showForUpdate/${this.editPatientId}/documents/${this.recordId}/${key}`
      : `${environment.baseUrl}${resource}/${this.recordId}/documents/${key}`;
    this.pending = this.http.get(url, {
      params: this.referralType ? {type: this.referralType} : undefined,
      headers: {'X-Skip-Cache': 'true'},
      responseType: 'blob',
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading = ''),
    ).subscribe({
      next: blob => {
        const objectUrl = URL.createObjectURL(blob);
        const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'pdf';
        const viewer = this.dialog.open(FileViewerComponent, {
          data: {url: objectUrl, title, mimeType: blob.type, fileName: `${title}.${extension}`},
          width: 'min(96vw, 1200px)', height: 'min(92vh, 860px)',
          maxWidth: '100vw', maxHeight: '100vh', panelClass: 'file-viewer-dialog',
          autoFocus: false, ariaLabel: title,
        });
        viewer.afterClosed().subscribe(() => URL.revokeObjectURL(objectUrl));
      },
      error: () => this.feedback.error('Unable to open document', key === 'combined'
        ? 'The combined PDF could not be prepared. Try previewing the individual files.'
        : 'The selected file is unavailable.'),
    });
  }
}
