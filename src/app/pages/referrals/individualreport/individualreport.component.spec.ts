import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ReferralService } from '../../../services/Referral/referral.service';
import { IndividualreportComponent } from './individualreport.component';

describe('IndividualreportComponent', () => {
  let component: IndividualreportComponent;
  let fixture: ComponentFixture<IndividualreportComponent>;
  let getReportById: jasmine.Spy;

  beforeEach(async () => {
    getReportById = jasmine.createSpy().and.returnValues(
      throwError(() => ({status: 404})),
      of({data: {referral_number: 'REF-7', bills: []}}),
    );
    await TestBed.configureTestingModule({
      imports: [IndividualreportComponent],
      providers: [
        {provide: ActivatedRoute, useValue: {snapshot: {paramMap: convertToParamMap({id: '7'})}}},
        {provide: ReferralService, useValue: {getReportById}},
        {provide: MatDialogRef, useValue: {close: jasmine.createSpy()}},
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(IndividualreportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('retries an unavailable report in place and exports only the report body', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('This referral report could not be found.');
    expect(root.querySelector('.report-download')).toBeNull();
    root.querySelector<HTMLButtonElement>('.report-unavailable button')!.click();
    fixture.detectChanges();
    expect(getReportById).toHaveBeenCalledTimes(2);
    expect(root.querySelector('#print-area')?.textContent).toContain('REF-7');
    expect(root.querySelector('#print-area button')).toBeNull();
    spyOn(component, 'downloadReport');
    root.querySelector<HTMLButtonElement>('.report-download')!.click();
    expect(component.downloadReport).toHaveBeenCalled();
  });
});
