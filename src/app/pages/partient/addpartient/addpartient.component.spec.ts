import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { PartientService } from '../../../services/partient/partient.service';
import { LocationService } from '../../../services/system-configuration/location.service';

import { AddpartientComponent } from './addpartient.component';

describe('AddpartientComponent', () => {
  let component: AddpartientComponent;
  let fixture: ComponentFixture<AddpartientComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddpartientComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { patientFileId: null } },
        { provide: MatDialogRef, useValue: {} },
        { provide: FeedbackService, useValue: {} },
        { provide: PartientService, useValue: {} },
        { provide: LocationService, useValue: { getLocation: () => of({ data: [] }) } },
      ],
    })
    .overrideComponent(AddpartientComponent, { set: { template: '', imports: [] } })
    .compileComponents();

    fixture = TestBed.createComponent(AddpartientComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('requires an autocomplete selection for the patient location', () => {
    const location = component.patientForm.get('location_id')!;
    expect(location.hasError('required')).toBeTrue();
    location.setValue('Typed location');
    expect(location.hasError('locationSelection')).toBeTrue();
    location.setValue({ location_id: 'ZAN-001', label: 'Test location' });
    expect(location.valid).toBeTrue();
  });
});
