import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { FileViewerComponent } from '@shared/ui';
import { HistoryDocumentsComponent } from './history-documents.component';

describe('History document previews', () => {
  const files = [
    {key: 'history_file', label: 'Referral letter', available: true},
    {key: 'birth_file', label: 'Birth certificate', available: true},
    {key: 'passport_file', label: 'Passport', available: true},
    {key: 'mri_file', label: 'MRI report', available: true},
  ];
  let open: jasmine.Spy;
  let http: HttpTestingController;

  beforeEach(() => {
    open = jasmine.createSpy().and.returnValue({afterClosed: () => of(null)});
    TestBed.configureTestingModule({
      imports: [HistoryDocumentsComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        {provide: MatDialog, useValue: {open}},
        {provide: FeedbackService, useValue: {}},
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  for (const mode of [undefined, 'referral', 'history'] as const) {
    it('shows each attachment and the combined PDF for ' + (mode || 'patient history'), () => {
      const fixture = TestBed.createComponent(HistoryDocumentsComponent);
      fixture.componentRef.setInput('documents', files);
      fixture.componentRef.setInput('recordId', 42);
      fixture.componentRef.setInput('referralType', mode);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      for (const file of files) expect(root.textContent).toContain(file.label);
      for (const file of [...files, {key: 'combined', label: 'Combined patient documents'}]) {
        const button = file.key === 'combined' ? '.heading button' : 'button[aria-label="Preview ' + file.label + '"]';
        root.querySelector<HTMLButtonElement>(button)!.click();
        const path = (mode ? 'referrals' : 'patient-histories') + '/42/documents/' + file.key;
        const request = http.expectOne(req => req.url.endsWith(path));
        expect(request.request.params.get('type')).toBe(mode ?? null);
        const mimeType = file.key === 'birth_file' ? 'image/png' : 'application/pdf';
        request.flush(new Blob(['sample'], {type: mimeType}));
        expect(open).toHaveBeenCalledWith(FileViewerComponent, jasmine.objectContaining({
          data: jasmine.objectContaining({title: file.label, mimeType}),
        }));
        fixture.detectChanges();
      }
    });
  }

  it('allows standalone MRI preview and marks missing documents unavailable', () => {
    const fixture = TestBed.createComponent(HistoryDocumentsComponent);
    fixture.componentRef.setInput('recordId', 5);
    fixture.componentRef.setInput('documents', [files[3], {...files[0], available: false}]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('button').length).toBe(1);
    expect(root.querySelector('button')?.getAttribute('aria-label')).toBe('Preview MRI report');
    expect(root.textContent).toContain('File unavailable');
  });
});
