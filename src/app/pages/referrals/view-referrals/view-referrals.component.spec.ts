import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { LetterDocumentsService } from '../../../services/letters/letter-documents.service';
import { ReferralService } from '../../../services/Referral/referral.service';
import { PermissionService } from '../../../services/authentication/permission.service';
import { ViewReferralsComponent } from './view-referrals.component';

describe('ViewReferralsComponent', () => {
  let component: ViewReferralsComponent;
  let fixture: ComponentFixture<ViewReferralsComponent>;
  let router: Router;
  const record = {
    status: 'Confirmed', case_status: null, case_status_label: 'Case link needs review', case_link_resolved: false,
    record_type: 'referral', patient: { name: 'Test patient' }, referrals: [{ referral_id: 8 }],
    hospitals: [{ hospital_id: 1 }], has_followup: true,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ViewReferralsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: PermissionService, useValue: { parmissionMatched: () => true, hasAnyStoredRole: () => false } },
        { provide: ReferralService, useValue: { getAllRefferal: () => of({ data: [record], meta: { total: 1 } }) } },
        { provide: FeedbackService, useValue: { fire: jasmine.createSpy('fire') } },
        { provide: LetterDocumentsService, useValue: {} },
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
      ],
    })
    .compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ViewReferralsComponent);
    component = fixture.componentInstance;
    spyOn(component, 'getUserRole').and.returnValue('ROLE DG');
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('links DG users from Referrals to Confirmed referrals', () => {
    expect(fixture.nativeElement.querySelector('a[href$="/confirm0000111101"]')).toBeNull();

    const roles = spyOn(TestBed.inject(PermissionService), 'hasAnyStoredRole').and.returnValue(true);
    fixture.detectChanges();

    expect(roles).toHaveBeenCalledWith(['ROLE DIRECTOR GENERAL']);
    const link = fixture.nativeElement.querySelector('a[href$="/confirm0000111101"]');
    expect(link?.textContent.trim()).toBe('Confirmed referrals');
  });

  it('shows the referral status without a Record check column', () => {
    const table: HTMLTableElement = fixture.nativeElement.querySelector('table');
    const status = table.querySelector('td.mat-column-status')!;
    expect(status.textContent?.trim()).toBe('Confirmed');
    expect(table.querySelector('.mat-column-record_check')).toBeNull();
    expect(table.textContent).not.toContain('Case link needs review');
  });

  it('does not substitute the confirmed case status for referral outcome statuses', () => {
    for (const status of ['Closed', 'Transferred', 'Death', 'Expired', 'Cancelled', 'Pending', 'BoardedOut']) {
      expect(component.displayStatus({ ...record, status, case_status: 'confirmed', case_status_label: 'Confirmed', case_link_resolved: true })).toBe(status);
    }
  });

  it('uses the referral status from older responses', () => {
    expect(component.displayStatus({ status: 'Confirmed', case_status_label: 'Confirmed by DG' })).toBe('Confirmed');
    expect(component.displayStatus({ ...record, status: undefined })).toBe('N/A');
    expect(component.displayStatus({ ...record, case_link_resolved: true })).toBe('Confirmed');
  });

  it('preserves workflow labels for histories that have no referral yet', () => {
    expect(component.displayStatus({ record_type: 'history', status: 'Pending', case_status: 'approved', case_status_label: 'Approved by DCS' })).toBe('Approved by DCS');
    expect(component.displayStatus({ is_recommendation_only: true, case_status: 'requested' })).toBe('Awaiting DCS Approval');
    expect(component.displayStatus({ record_type: 'history', status: 'BoardedOut', case_status: 'boarded_out' })).toBe('Boarded Out');
  });

  it('keeps follow-up and record navigation independent of a case-link warning', () => {
    expect(component.canViewFollowup(record)).toBeTrue();
    expect(component.canViewFollowup({ ...record, status: 'Pending' })).toBeFalse();
    component.viewfollowup(record);
    expect(router.navigate).toHaveBeenCalledWith(['/pages/config/referrals/view-follow-up', 8]);
    component.displayMoreData(record);
    expect(router.navigate).toHaveBeenCalledWith(['/pages/config/referrals/more', 8], { queryParams: { type: 'referral' } });
  });

  it('opens the referral that has the follow-up when one case contains multiple referrals', () => {
    const groupedCase = {
      ...record,
      referrals: [
        { referral_id: 7, has_followup: false },
        { referral_id: 9, has_followup: true },
      ],
    };

    component.viewfollowup(groupedCase);

    expect(router.navigate).toHaveBeenCalledWith(['/pages/config/referrals/view-follow-up', 9]);
  });
});
