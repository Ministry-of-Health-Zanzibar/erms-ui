import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, Subject } from 'rxjs';
import { ReferralService } from '../../../services/Referral/referral.service';
import { HospitalService } from '../../../services/system-configuration/hospital.service';
import { ChangeConfirmedHospitalDialogComponent } from './change-confirmed-hospital-dialog.component';

describe('ChangeConfirmedHospitalDialogComponent', () => {
  let fixture: ComponentFixture<ChangeConfirmedHospitalDialogComponent>;
  let dialog: jasmine.SpyObj<MatDialogRef<ChangeConfirmedHospitalDialogComponent>>;
  let referrals: jasmine.SpyObj<ReferralService>;

  beforeEach(async () => {
    dialog = jasmine.createSpyObj('MatDialogRef', ['close']);
    referrals = jasmine.createSpyObj('ReferralService', ['changeConfirmedHospital']);
    await TestBed.configureTestingModule({
      imports: [ChangeConfirmedHospitalDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: { referralId: 8, hospitalId: 4, hospitalName: 'Current hospital' } },
        { provide: MatDialogRef, useValue: dialog },
        { provide: ReferralService, useValue: referrals },
        { provide: HospitalService, useValue: {
          getAllHospital: () => of({ data: [{ hospital_id: 5, hospital_name: 'New hospital' }] }),
        } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChangeConfirmedHospitalDialogComponent);
    fixture.detectChanges();
  });

  it('shows the shared header, the current hospital, and the header close action', () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('app-form-header h2')?.textContent).toContain('Change confirmed hospital');
    expect(element.querySelector<HTMLInputElement>('input[readonly]')?.value).toBe('Current hospital');

    element.querySelector<HTMLButtonElement>('app-form-header button')?.click();

    expect(dialog.close).toHaveBeenCalledOnceWith();
  });

  it('submits from the shared footer and prevents closing while saving', () => {
    const response = new Subject<{ message: string; letter_reissued: boolean }>();
    referrals.changeConfirmedHospital.and.returnValue(response);
    fixture.componentInstance.form.setValue({ hospitalId: 5, reason: ' Correct the destination ' });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('.ui-form-dialog__actions button[type="submit"]')?.click();
    fixture.detectChanges();

    expect(referrals.changeConfirmedHospital).toHaveBeenCalledOnceWith(8, {
      hospital_id: 5, expected_hospital_id: 4, reason: 'Correct the destination',
    });
    expect(element.querySelector<HTMLButtonElement>('app-form-header button')?.disabled).toBeTrue();
    expect(element.querySelector<HTMLButtonElement>('.ui-form-dialog__actions button[type="button"]')?.disabled).toBeTrue();

    response.next({ message: 'Confirmed hospital changed.', letter_reissued: false });
    response.complete();

    expect(dialog.close).toHaveBeenCalledOnceWith('Confirmed hospital changed.');
  });
});
