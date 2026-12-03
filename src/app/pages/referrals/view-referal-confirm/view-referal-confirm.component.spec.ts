import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { FeedbackService } from '@shared/services/feedback.service';
import { of, Subject } from 'rxjs';
import { PermissionService } from '../../../services/authentication/permission.service';
import { LetterDocumentsService } from '../../../services/letters/letter-documents.service';
import { ReferralService } from '../../../services/Referral/referral.service';
import { ChangeConfirmedHospitalDialogComponent } from './change-confirmed-hospital-dialog.component';
import { ViewReferalConfirmComponent } from './view-referal-confirm.component';

describe('ViewReferalConfirmComponent', () => {
  let fixture: ComponentFixture<ViewReferalConfirmComponent>;
  let permissions: jasmine.SpyObj<PermissionService>;
  let dialog: jasmine.SpyObj<MatDialog>;
  let referrals: jasmine.SpyObj<ReferralService>;
  const hospital = { hospital_id: 4, hospital_name: 'Current hospital' };
  const referral = { referral_id: 8, status: 'Confirmed', hospital_id: 4, hospital };
  const row = {
    patient: { name: 'Test patient' },
    reason: { referral_reason_name: 'Test reason' },
    status: 'Confirmed',
    has_followup: false,
    hospitals: [hospital],
    referrals: [referral, { ...referral, referral_id: 9, status: 'Transferred' }],
  };

  beforeEach(async () => {
    permissions = jasmine.createSpyObj('PermissionService', ['hasAnyStoredRole', 'parmissionMatched']);
    permissions.hasAnyStoredRole.and.returnValue(false);
    dialog = jasmine.createSpyObj('MatDialog', ['open']);
    dialog.open.and.returnValue({ afterClosed: () => of(undefined) } as ReturnType<MatDialog['open']>);
    referrals = jasmine.createSpyObj('ReferralService', ['getAllRefferal']);
    referrals.getAllRefferal.and.returnValue(of({ statusCode: 200, data: [row] }));

    await TestBed.configureTestingModule({
      imports: [ViewReferalConfirmComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: PermissionService, useValue: permissions },
        { provide: ReferralService, useValue: referrals },
        { provide: FeedbackService, useValue: {} },
        { provide: LetterDocumentsService, useValue: {} },
      ],
    }).overrideProvider(MatDialog, { useValue: dialog }).compileComponents();

    fixture = TestBed.createComponent(ViewReferalConfirmComponent);
    fixture.detectChanges();
  });

  it('renders the DG action alongside Print and opens the matching referral', () => {
    permissions.hasAnyStoredRole.and.returnValue(true);
    fixture.detectChanges();

    const actionCell: HTMLElement = fixture.nativeElement.querySelector('td.mat-column-action');
    const buttons = actionCell.querySelectorAll<HTMLButtonElement>('button[aria-label="Change hospital for Current hospital"]');
    expect(buttons.length).toBe(1);
    expect(buttons[0].textContent).toContain('Change hospital');
    expect(actionCell.querySelector('emr-segmented')?.textContent).toContain('print');

    buttons[0].click();

    expect(permissions.hasAnyStoredRole).toHaveBeenCalledWith(['ROLE DIRECTOR GENERAL']);
    expect(dialog.open).toHaveBeenCalledOnceWith(ChangeConfirmedHospitalDialogComponent, {
      width: '520px',
      data: { referralId: 8, hospitalId: 4, hospitalName: 'Current hospital' },
    });
  });

  it('leaves Print available to users without the DG role', () => {
    const actionCell: HTMLElement = fixture.nativeElement.querySelector('td.mat-column-action');
    expect(actionCell.querySelector('button[aria-label^="Change hospital"]')).toBeNull();
    expect(actionCell.querySelector('emr-segmented')?.textContent).toContain('print');
  });

  it('hides Change hospital when any referral in the confirmed case has a follow-up', () => {
    permissions.hasAnyStoredRole.and.returnValue(true);
    fixture.componentInstance.dataSource.data = [{
      ...row,
      has_followup: true,
      referrals: [referral, { ...referral, referral_id: 9, status: 'Transferred', has_followup: true }],
    }];
    fixture.detectChanges();

    const actionCell: HTMLElement = fixture.nativeElement.querySelector('td.mat-column-action');
    expect(actionCell.querySelector('button[aria-label^="Change hospital"]')).toBeNull();
    expect(actionCell.querySelector('emr-segmented')?.textContent).toContain('print');
  });

  it('refreshes the current page and overlays the existing rows until the results arrive', () => {
    const response = new Subject<unknown>();
    referrals.getAllRefferal.and.returnValue(response);
    fixture.componentInstance.currentPage = 2;
    fixture.componentInstance.searchTerm = 'Test patient';
    const element: HTMLElement = fixture.nativeElement;
    const refresh = element.querySelector<HTMLButtonElement>('button[aria-label="Refresh table"]')!;

    refresh.click();
    fixture.detectChanges();

    expect(referrals.getAllRefferal).toHaveBeenCalledWith({
      page: 2, per_page: 25, search: 'Test patient', status: 'Confirmed',
    });
    expect(refresh.disabled).toBeTrue();
    const overlay = element.querySelector<HTMLElement>('.ui-table-region__overlay')!;
    const rows = element.querySelector<HTMLElement>('.ui-table-region__rows')!;
    expect(getComputedStyle(overlay).position).toBe('absolute');
    expect(overlay.parentElement).toBe(rows.parentElement);
    expect(rows.textContent).toContain('TEST PATIENT');

    response.next({ statusCode: 200, data: [{ ...row, patient: { name: 'Updated patient' } }] });
    response.complete();
    fixture.detectChanges();

    expect(element.querySelector('.ui-table-region__overlay')).toBeNull();
    expect(rows.textContent).toContain('UPDATED PATIENT');
    expect(refresh.disabled).toBeFalse();
  });
});
