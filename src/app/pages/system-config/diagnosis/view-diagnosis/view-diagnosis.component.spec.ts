import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../../../../services/authentication/permission.service';
import { DiagnosisService } from '../../../../services/system-configuration/diagnosis.service';
import { LocationService } from '../../../../services/system-configuration/location.service';
import { LocationComponent } from '../../locations/location/location.component';
import { AddDiagnosisComponent } from '../add-diagnosis/add-diagnosis.component';
import { UploadDiagnosisComponent } from '../upload-diagnosis/upload-diagnosis.component';
import { ViewDiagnosisComponent } from './view-diagnosis.component';

describe('Diagnosis records', () => {
  const active = {uuid: '1', diagnosis_code: 'A1', diagnosis_name: 'Sample', deleted_at: null};
  const blocked = {...active, uuid: '2', diagnosis_code: 'A2', deleted_at: '2026-01-01'};
  const response = {statusCode: 200, data: [active, blocked], meta: {total: 80}};
  let fixture: ComponentFixture<ViewDiagnosisComponent>;
  let root: HTMLElement;
  let getDiagnoses: jasmine.Spy;
  let canCreate: boolean;

  beforeEach(async () => {
    canCreate = true;
    getDiagnoses = jasmine.createSpy().and.returnValue(of(response));
    await TestBed.configureTestingModule({
      imports: [ViewDiagnosisComponent, LocationComponent],
      providers: [
        provideNoopAnimations(), provideRouter([]),
        {provide: PermissionService, useValue: {
          parmissionMatched: (permissions: string[]) => canCreate || !permissions.includes('Create Diagnoses'),
        }},
        {provide: DiagnosisService, useValue: {getDiagnosises: getDiagnoses}},
        {provide: LocationService, useValue: {getAllLocation: () => of({statusCode: 200, data: []})}},
        {provide: FeedbackService, useValue: {}},
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ViewDiagnosisComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('matches the Locations controls and headers in both themes', () => {
    const locations = TestBed.createComponent(LocationComponent);
    locations.detectChanges();
    const reference: HTMLElement = locations.nativeElement;
    reference.after(root);
    const html = document.documentElement;
    const wasDark = html.classList.contains('dark');
    const appearance = (element: Element) => {
      const style = getComputedStyle(element);
      return [style.color, style.backgroundColor, style.backgroundImage, style.padding, style.font, style.borderRadius];
    };
    try {
      for (const dark of [false, true]) {
        html.classList.toggle('dark', dark);
        for (const selector of ['app-table-toolbar button', 'mat-form-field', 'th', 'mat-paginator']) {
          const expected = Array.from(reference.querySelectorAll(selector), appearance);
          expect(expected.length).toBeGreaterThan(0);
          expect(Array.from(root.querySelectorAll(selector), appearance)).withContext(selector).toEqual(expected);
        }
      }
    } finally {
      html.classList.toggle('dark', wasDark);
    }
  });

  it('keeps the template download and the upload and add dialogs behind Create Diagnoses', () => {
    const open = spyOn(TestBed.inject(MatDialog), 'open').and.returnValue({afterClosed: () => of(null)} as any);
    const download = spyOn(fixture.componentInstance, 'downloadFile');
    const actions = root.querySelectorAll<HTMLButtonElement>('[uiToolbarActions] button');
    expect(actions.length).toBe(3);
    actions.forEach(button => button.click());
    expect(download).toHaveBeenCalledOnceWith('diagnosis.xlsx');
    expect(open).toHaveBeenCalledWith(UploadDiagnosisComponent, jasmine.anything());
    expect(open).toHaveBeenCalledWith(AddDiagnosisComponent, jasmine.anything());
    canCreate = false;
    fixture.detectChanges();
    expect(root.querySelector('[uiToolbarActions] button')).toBeNull();
    expect(root.querySelector('input')).toBeTruthy();
  });

  it('preserves page numbering and resets to page one on search', fakeAsync(() => {
    root.querySelector<HTMLButtonElement>('.mat-mdc-paginator-navigation-next')!.click();
    fixture.detectChanges();
    expect(getDiagnoses.calls.mostRecent().args[0]).toEqual({page: 2, per_page: 25, search: ''});
    expect(root.querySelector('td.mat-column-id')?.textContent?.trim()).toBe('26');
    const search = root.querySelector('input')!;
    search.value = ' Sample ';
    search.dispatchEvent(new Event('input'));
    tick(300);
    expect(getDiagnoses.calls.mostRecent().args[0]).toEqual({page: 1, per_page: 25, search: 'Sample'});
  }));

  it('shows shared progress, retry and empty states independently', () => {
    spyOn(console, 'error');
    const pending = new Subject<any>();
    getDiagnoses.and.returnValues(pending, of({statusCode: 200, data: []}));
    const refresh = root.querySelector<HTMLButtonElement>('[aria-label="Refresh table"]')!;
    refresh.click();
    fixture.detectChanges();
    expect(refresh.disabled).toBeTrue();
    expect(root.querySelector('app-table-region app-loading-state')).toBeTruthy();
    pending.error({error: {message: 'Please retry'}});
    fixture.detectChanges();
    expect(root.querySelector('app-table-region [role=alert]')?.textContent).toContain('Please retry');
    root.querySelector<HTMLButtonElement>('app-table-region [role=alert] button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelector('app-empty-state')?.textContent).toContain('No diagnoses found');
  });

  it('keeps block and restore confirmations linked to their respective records', () => {
    const confirm = spyOn(fixture.componentInstance, 'confirmBlock');
    const switches = root.querySelectorAll<HTMLButtonElement>('mat-slide-toggle button');
    expect(switches[0].getAttribute('aria-checked')).toBe('true');
    expect(switches[1].getAttribute('aria-checked')).toBe('false');
    switches.forEach(button => button.click());
    expect(confirm.calls.allArgs()).toEqual([[active], [blocked]]);
  });
});
