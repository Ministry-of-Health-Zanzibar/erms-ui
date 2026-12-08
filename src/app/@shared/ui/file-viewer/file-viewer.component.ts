import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, NgZone, OnDestroy, PLATFORM_ID, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NgxExtendedPdfViewerModule, NgxExtendedPdfViewerService, pdfDefaultOptions } from 'ngx-extended-pdf-viewer';
import { catchError, EMPTY, finalize, of, Subscription } from 'rxjs';
import { environment } from '../../../../environments/environment.prod';
import { LoadingStateComponent } from '../loading-state/loading-state.component';

const PDF_PREVIEW_TIMEOUT_MS = 30_000;

export interface FileViewerData {
  url: string;
  loading?: boolean;
  fileName?: string;
  title?: string;
  mimeType?: string;
  printTrackingUrl?: string;
  printTrackingBody?: Record<string, unknown>;
  showPrintAction?: boolean;
}

@Component({
  selector: 'app-file-viewer',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatTooltipModule,
    NgxExtendedPdfViewerModule,
    LoadingStateComponent,
  ],
  templateUrl: './file-viewer.component.html',
  styleUrl: './file-viewer.component.scss',
})
export class FileViewerComponent implements OnDestroy {
  fileUrl: string;
  readonly fileName: string;
  readonly title: string;
  readonly mimeType: string;
  readonly printTrackingUrl?: string;
  readonly printTrackingBody?: Record<string, unknown>;
  readonly showPrintAction: boolean;
  readonly ignoredPdfKeys = ['Ctrl+O', 'Cmd+O', 'Ctrl+S', 'Cmd+S', 'Ctrl+P', 'Cmd+P'];
  readonly pdfZoomLevels = ['page-fit', 'page-width', 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

  isLoading = false;
  isPreviewLoading = false;
  previewError = false;
  previewSource: string | Blob | null = null;
  @ViewChild('htmlFrame') private htmlFrame?: ElementRef<HTMLIFrameElement>;
  findbarVisible = false;
  isDownloading = false;
  isPrinting = false;
  printStarted = false;
  isMaximized = false;
  statusMessage = '';
  private previewTimeout?: ReturnType<typeof setTimeout>;
  private previewRequest?: Subscription;

  constructor(
    @Inject(MAT_DIALOG_DATA) data: FileViewerData,
    private readonly dialogRef: MatDialogRef<FileViewerComponent>,
    private readonly http: HttpClient,
    private readonly pdfViewer: NgxExtendedPdfViewerService,
    private readonly zone: NgZone,
    private readonly sanitizer: DomSanitizer,
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {
    this.fileUrl = data.url;
    this.fileName = this.resolveFileName(data.fileName, data.url);
    this.title = data.title?.trim() || this.fileName;
    this.mimeType = data.mimeType?.toLowerCase() || '';
    this.printTrackingUrl = data.printTrackingUrl;
    this.printTrackingBody = data.printTrackingBody;
    this.showPrintAction = data.showPrintAction !== false;
    this.isLoading = !!data.loading;
    if (isPlatformBrowser(this.platformId)) {
      pdfDefaultOptions.assetsFolder = new URL('assets/pdf-viewer', document.baseURI).href;
    }
    this.startPreview();
  }

  setFile(url: string): void {
    this.fileUrl = url;
    this.isLoading = false;
    this.previewError = false;
    this.findbarVisible = false;
    this.startPreview();
  }

  previewLoaded(): void {
    this.finishPreview(false);
  }

  previewFailed(): void {
    this.finishPreview(true);
  }

  ngOnDestroy(): void {
    this.stopPreviewLoad();
  }

  get isPdf(): boolean {
    return this.mimeType === 'application/pdf' || /\.pdf$/i.test(this.pathWithoutQuery);
  }

  get isImage(): boolean {
    return this.mimeType.startsWith('image/') || /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(this.pathWithoutQuery);
  }

  get isHtml(): boolean {
    return this.mimeType === 'text/html' || /\.html?$/i.test(this.pathWithoutQuery);
  }

  get safeHtmlPreviewUrl(): SafeResourceUrl | null {
    return this.isHtml ? this.sanitizer.bypassSecurityTrustResourceUrl(this.fileUrl) : null;
  }

  get canPreview(): boolean {
    return this.isPdf || this.isImage || this.isHtml;
  }

  get fileTypeLabel(): string {
    if (this.isPdf) {
      return 'PDF document';
    }

    if (this.isImage) {
      return 'Image file';
    }

    const extension = this.fileName.split('.').pop();
    return extension && extension !== this.fileName ? extension.toUpperCase() + ' file' : 'Document file';
  }

  get fileIcon(): string {
    if (this.isPdf) {
      return 'picture_as_pdf';
    }

    if (this.isImage) {
      return 'image';
    }

    return 'description';
  }

  close(): void {
    this.dialogRef.close({ printed: this.printStarted });
  }

  toggleMaximized(): void {
    this.isMaximized = !this.isMaximized;

    if (this.isMaximized) {
      this.dialogRef.addPanelClass('file-viewer-dialog--maximized');
      this.dialogRef.updateSize('100vw', '100vh');
    } else {
      this.dialogRef.removePanelClass('file-viewer-dialog--maximized');
      this.dialogRef.updateSize('min(96vw, 1200px)', 'min(92vh, 860px)');
    }
  }

  downloadFile(): void {
    if (this.isLoading || this.isDownloading || !isPlatformBrowser(this.platformId)) {
      return;
    }

    if (this.previewSource instanceof Blob) {
      this.triggerDownload(this.previewSource);
      this.statusMessage = 'Download started.';
      return;
    }

    this.isDownloading = true;
    this.statusMessage = 'Preparing download…';

    this.http.get(this.fileUrl, { responseType: 'blob' }).pipe(
      finalize(() => this.isDownloading = false),
    ).subscribe({
      next: (file) => {
        this.triggerDownload(file);
        this.statusMessage = 'Download started.';
      },
      error: () => {
        // A direct download is a useful fallback for public storage links that
        // do not allow the browser to read the response through XHR.
        this.triggerDirectDownload();
        this.statusMessage = 'Download started.';
      },
    });
  }

  printFile(): void {
    if (!this.showPrintAction
      || this.isLoading
      || this.isPreviewLoading
      || this.previewError
      || this.isPrinting
      || !isPlatformBrowser(this.platformId)) {
      return;
    }

    this.isPrinting = true;
    this.statusMessage = 'Preparing print…';
    let auditFailed = false;

    const trackingRequest = this.printTrackingUrl
      ? this.http.post(this.printTrackingUrl, this.printTrackingBody || {}).pipe(
          catchError((error: HttpErrorResponse) => {
            if (error.status === 409 && this.printTrackingBody?.['referral_letter_version']) {
              this.statusMessage = 'The referral letter has changed. Reopen it before printing.';
              return EMPTY;
            }
            auditFailed = true;
            return of(null);
          }),
        )
      : of(null);

    trackingRequest.pipe(
      finalize(() => this.isPrinting = false),
    ).subscribe(() => {
      this.printStarted = !auditFailed || !this.printTrackingUrl;
      this.statusMessage = auditFailed
        ? 'Print dialog opened, but the print audit could not be saved.'
        : 'Print dialog opened.';
      if (this.isPdf) {
        this.pdfViewer.print();
      } else if (this.isHtml) {
        this.htmlFrame?.nativeElement.contentWindow?.print();
      }
    });
  }

  private get pathWithoutQuery(): string {
    return this.fileUrl.split(/[?#]/, 1)[0].toLowerCase();
  }

  private startPreview(): void {
    this.stopPreviewLoad();
    this.previewSource = null;
    this.isPreviewLoading = !this.isLoading && this.isPdf;
    if (!this.isPreviewLoading || !isPlatformBrowser(this.platformId)) return;

    this.previewTimeout = this.zone.runOutsideAngular(() =>
      setTimeout(() => this.previewFailed(), PDF_PREVIEW_TIMEOUT_MS),
    );
    const uploadEndpoint = this.getUploadPreviewEndpoint();
    if (!uploadEndpoint) {
      this.previewSource = this.fileUrl;
      return;
    }

    this.previewRequest = this.http.get(uploadEndpoint, {
      responseType: 'blob',
      headers: { 'X-Skip-Cache': 'true' },
    }).subscribe({
      next: file => this.previewSource = file,
      error: () => this.previewFailed(),
    });
  }

  private getUploadPreviewEndpoint(): string | undefined {
    const fileBase = new URL(environment.fileUrl, this.document.baseURI);
    let url: URL;
    try {
      url = new URL(this.fileUrl, this.document.baseURI);
    } catch {
      return undefined;
    }
    const basePath = fileBase.pathname.replace(/\/?$/, '/');
    if (url.origin !== fileBase.origin || url.origin === this.document.location?.origin || !url.pathname.startsWith(basePath)) {
      return undefined;
    }

    const path = url.pathname.slice(basePath.length);
    const upload = /^uploads\/(patientFiles|patientLists|historyFiles)\/([^/]+\.[pP][dD][fF])$/.exec(path);
    if (!upload) return undefined;

    const apiBase = new URL(environment.baseUrl, this.document.baseURI);
    return new URL(`file-previews/${upload[1]}/${upload[2]}`, apiBase).href;
  }

  private finishPreview(failed: boolean): void {
    if (!this.isPreviewLoading) return;

    const timeout = this.previewTimeout;
    // PDF.js emits its events outside Angular's zone.
    this.zone.run(() => queueMicrotask(() => {
      if (this.previewTimeout !== timeout) return;

      this.stopPreviewLoad();
      this.isPreviewLoading = false;
      this.previewError = failed;
    }));
  }

  private stopPreviewLoad(): void {
    clearTimeout(this.previewTimeout);
    this.previewTimeout = undefined;
    this.previewRequest?.unsubscribe();
    this.previewRequest = undefined;
  }

  private resolveFileName(fileName: string | undefined, url: string): string {
    const suppliedName = fileName?.trim();
    if (suppliedName) {
      return suppliedName;
    }

    const pathName = url.split(/[?#]/, 1)[0].split('/').pop() || 'document';

    try {
      return decodeURIComponent(pathName) || 'document';
    } catch {
      return pathName || 'document';
    }
  }

  private triggerDownload(file: Blob): void {
    const objectUrl = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = this.fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  private triggerDirectDownload(): void {
    const anchor = document.createElement('a');
    anchor.href = this.fileUrl;
    anchor.download = this.fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
}
