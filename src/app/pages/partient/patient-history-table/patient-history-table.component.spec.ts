import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PermissionService } from '../../../services/authentication/permission.service';
import { PartientService } from '../../../services/partient/partient.service';
import { PatiantComponent } from '../patiant/patiant.component';

import { PatientHistoryTableComponent } from './patient-history-table.component';

describe('PatientHistoryTableComponent', () => {
  let component: PatientHistoryTableComponent;
  let fixture: ComponentFixture<PatientHistoryTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatientHistoryTableComponent, PatiantComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        {provide: MatDialogRef, useValue: {close: jasmine.createSpy()}},
        {provide: ActivatedRoute, useValue: {paramMap: of(convertToParamMap({id: '12'}))}},
        {provide: PermissionService, useValue: {parmissionMatched: () => true, hasAnyStoredRole: () => false}},
        {provide: PartientService, useValue: {
          getPartients: () => of({data: []}),
          getPartientHistoryListById: () => of({
            statusCode: 200,
            data: {patient: {patient_id: 12, name: 'Sample Patient', patient_histories: [{file_number: 'A1'}]}},
          }),
        }},
        {provide: FeedbackService, useValue: {}},
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(PatientHistoryTableComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('matches the Patients table headers in light and dark modes', () => {
    const patients = TestBed.createComponent(PatiantComponent);
    patients.detectChanges();
    const reference: HTMLElement = patients.nativeElement;
    const html = document.documentElement;
    const wasDark = html.classList.contains('dark');
    const root: HTMLElement = fixture.nativeElement;
    // TestBed detaches the first fixture when it creates the second one.
    reference.after(root);
    const tables = root.querySelectorAll('table');
    expect(tables.length).toBe(2);
    const appearance = (cell: Element) => {
      const style = getComputedStyle(cell);
      return [style.color, style.backgroundColor, style.font, style.padding, style.textAlign];
    };
    try {
      for (const dark of [false, true]) {
        html.classList.toggle('dark', dark);
        const regular = appearance(reference.querySelector('th.mat-column-name')!);
        const action = appearance(reference.querySelector('th.mat-column-action')!);
        tables.forEach(table => {
          const headers = table.querySelectorAll('th');
          expect(headers.length).toBeGreaterThan(0);
          headers.forEach(cell => {
            const expected = cell.classList.contains('mat-column-actions') ? action : regular;
            expect(appearance(cell)).withContext(cell.textContent || '').toEqual(expected);
          });
        });
      }
    } finally {
      html.classList.toggle('dark', wasDark);
    }
  });
});
