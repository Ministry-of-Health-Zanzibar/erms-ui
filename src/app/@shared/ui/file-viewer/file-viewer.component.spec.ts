import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { jsPDF } from 'jspdf';
import {
  NgxExtendedPdfViewerComponent,
  NgxExtendedPdfViewerModule,
  NgxExtendedPdfViewerService,
} from 'ngx-extended-pdf-viewer';
import { environment } from '../../../../environments/environment.prod';
import { FileViewerComponent } from './file-viewer.component';

describe('FileViewerComponent letter loading', () => {
  let fixture: ComponentFixture<FileViewerComponent>;
  let component: FileViewerComponent;
  let http: HttpTestingController;
  let dialog: jasmine.SpyObj<MatDialogRef<FileViewerComponent>>;
  let printer: jasmine.SpyObj<NgxExtendedPdfViewerService>;

  beforeEach(async () => {
    dialog = jasmine.createSpyObj('MatDialogRef', ['close']);
    printer = jasmine.createSpyObj('NgxExtendedPdfViewerService', ['print']);
    await TestBed.configureTestingModule({
      imports: [FileViewerComponent],
      providers: [
        provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: {
          url: '', loading: true, fileName: 'letter.pdf', mimeType: 'application/pdf',
          title: 'Referral letter', printTrackingUrl: '/test-letter/print', printTrackingBody: { language: 'sw' },
        } },
        { provide: MatDialogRef, useValue: dialog },
        { provide: NgxExtendedPdfViewerService, useValue: printer },
      ],
    }).overrideComponent(FileViewerComponent, {
      remove: { imports: [NgxExtendedPdfViewerModule] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    }).compileComponents();
    fixture = TestBed.createComponent(FileViewerComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('shows the loading state before mounting the PDF renderer', () => {
    expect(fixture.nativeElement.textContent).toContain('Preparing your letter');
    expect(fixture.nativeElement.querySelector('ngx-extended-pdf-viewer')).toBeNull();
    const buttons = fixture.nativeElement.querySelectorAll('.file-viewer__action');
    expect(Array.from(buttons).every((button: any) => button.disabled)).toBeTrue();
  });

  it('starts PDF loading eagerly and enables printing after the first page renders', fakeAsync(() => {
    component.setFile('blob:test-letter');
    fixture.detectChanges();
    const viewer = fixture.nativeElement.querySelector('ngx-extended-pdf-viewer') as HTMLElement;
    expect(viewer).not.toBeNull();
    expect(component.isLoading).toBeFalse();
    expect(component.isPreviewLoading).toBeTrue();
    viewer.dispatchEvent(new Event('pageRendered'));
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.isPreviewLoading).toBeFalse();
    expect(fixture.nativeElement.querySelector('app-loading-state')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[mattooltip="Print this document"]').disabled).toBeFalse();
  }));

  it('does not record a print while preparing or loading the PDF', () => {
    component.printFile();
    component.setFile('about:blank');
    component.printFile();
    http.expectNone('/test-letter/print');
    expect(component.printStarted).toBeFalse();
  });

  it('offers Download when the PDF renderer does not respond', fakeAsync(() => {
    component.setFile('blob:test-letter');
    tick(30_000);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('app-loading-state')).toBeNull();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Unable to preview this PDF');
    expect(element.querySelector<HTMLButtonElement>('button[mattooltip="Download this file"]')?.disabled).toBeFalse();
    expect(element.querySelector<HTMLButtonElement>('button[mattooltip="Print this document"]')?.disabled).toBeTrue();
  }));

  it('keeps the existing print tracking once the PDF is ready', fakeAsync(() => {
    component.setFile('about:blank');
    component.previewLoaded();
    flushMicrotasks();
    component.printFile();
    const request = http.expectOne('/test-letter/print');
    expect(request.request.body).toEqual({ language: 'sw' });
    expect(printer.print).not.toHaveBeenCalled();
    request.flush({ statusCode: 200 });
    expect(printer.print).toHaveBeenCalledTimes(1);
    component.close();
    expect(dialog.close).toHaveBeenCalledWith({ printed: true });
  }));

  it('allows closing the loading viewer without marking the letter printed', () => {
    component.close();
    expect(dialog.close).toHaveBeenCalledWith({ printed: false });
    http.expectNone('/test-letter/print');
  });

  it('asks the user to reopen a referral letter if the version has changed', fakeAsync(() => {
    component.printTrackingBody!['referral_letter_version'] = '12:4';
    component.setFile('about:blank');
    component.previewLoaded();
    flushMicrotasks();
    component.printFile();

    http.expectOne('/test-letter/print').flush({}, { status: 409, statusText: 'Conflict' });

    expect(component.statusMessage).toContain('Reopen it before printing');
    expect(component.printStarted).toBeFalse();
    expect(printer.print).not.toHaveBeenCalled();
  }));

  it('hides the print action for a view-only file', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [FileViewerComponent],
      providers: [
        provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: {
          url: '', loading: true, fileName: 'follow-up.pdf', mimeType: 'application/pdf',
          title: 'Uploaded follow-up letter', showPrintAction: false,
        } },
        { provide: MatDialogRef, useValue: dialog },
      ],
    }).compileComponents();
    const viewOnlyFixture = TestBed.createComponent(FileViewerComponent);
    viewOnlyFixture.detectChanges();

    expect(viewOnlyFixture.nativeElement.querySelector('button[mattooltip="Print this document"]')).toBeNull();
  });

  it('keeps Print and Download in the header and removes sharing controls', () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('button[mattooltip="Print this document"]')).not.toBeNull();
    expect(element.querySelector('button[mattooltip="Download this file"]')).not.toBeNull();
    expect(element.textContent).not.toContain('Share');
    expect(element.textContent).not.toContain('Copy link');
  });
});

describe('FileViewerComponent PDF controls', () => {
  it('loads an uploaded PDF through the API and renders search, page count, and zoom', async () => {
    const pdf = new jsPDF();
    pdf.text('First page', 20, 20);
    pdf.addPage();
    pdf.text('Searchable marker', 20, 20);
    const uploadPath = 'patientLists/test%20file.pdf';
    await TestBed.configureTestingModule({
      imports: [FileViewerComponent],
      providers: [
        provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { url: '', loading: true, fileName: 'test.pdf', mimeType: 'application/pdf' } },
        { provide: MatDialogRef, useValue: jasmine.createSpyObj('MatDialogRef', ['close']) },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(FileViewerComponent);
    const element: HTMLElement = fixture.nativeElement;
    element.style.width = '900px';
    element.style.height = '650px';
    const zone = fixture.ngZone!;
    fixture.autoDetectChanges();
    const http = TestBed.inject(HttpTestingController);
    zone.run(() => fixture.componentInstance.setFile(`${environment.fileUrl}uploads/${uploadPath}`));
    const request = http.expectOne(`${environment.baseUrl}file-previews/${uploadPath}`);
    expect(request.request.headers.get('X-Skip-Cache')).toBe('true');
    expect(element.querySelector('ngx-extended-pdf-viewer')).toBeNull();
    zone.run(() => request.flush(pdf.output('blob')));

    const waitForPreview = (step: string, condition: () => boolean) => zone.runOutsideAngular(async () => {
      for (let attempt = 0; attempt < 120; attempt++) {
        if (fixture.componentInstance.previewError) {
          throw new Error('The test PDF could not be rendered.');
        }
        if (condition()) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error('The PDF preview did not finish ' + step + '.');
    });

    try {
      await waitForPreview('rendering', () => !element.querySelector('app-loading-state'));
      expect(element.querySelector('iframe')).toBeNull();

      const toolbar = element.querySelector('[aria-label="PDF preview controls"]')!;
      expect(Array.from(toolbar.children, child => child.localName)).toEqual([
        'pdf-find-button', 'pdf-page-number', 'pdf-zoom-toolbar',
      ]);
      expect(toolbar.querySelector('#numPages')?.textContent).toContain('2');

      toolbar.querySelector<HTMLButtonElement>('#primaryViewFind')!.click();
      await waitForPreview('opening search', () => !!element.querySelector('#findbar:not(.hidden)'));
      const input = element.querySelector<HTMLInputElement>('#findInput')!;
      input.value = 'Searchable marker';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await waitForPreview('highlighting a search match', () => !!element.querySelector('.textLayer .highlight'));

      const page = element.querySelector<HTMLElement>('.pdfViewer .page')!;
      const oldWidth = page.getBoundingClientRect().width;
      toolbar.querySelector<HTMLButtonElement>('pdf-zoom-in button')!.click();
      await waitForPreview('zooming in', () => page.getBoundingClientRect().width > oldWidth);
      const scale = toolbar.querySelector<HTMLSelectElement>('#scaleSelect')!;
      const renderer = fixture.debugElement.query(By.directive(NgxExtendedPdfViewerComponent))
        .injector.get(NgxExtendedPdfViewerComponent);
      let zoomRendered = false;
      const renderSubscription = renderer.annotationLayerRendered.subscribe(() => zoomRendered = true);
      try {
        scale.value = '0.75';
        scale.dispatchEvent(new Event('change', { bubbles: true }));
        await waitForPreview('selecting a zoom level', () => zoomRendered && page.getBoundingClientRect().width < oldWidth);
      } finally {
        renderSubscription.unsubscribe();
      }
    } finally {
      fixture.destroy();
      http.verify();
    }
  }, 20000);
});
