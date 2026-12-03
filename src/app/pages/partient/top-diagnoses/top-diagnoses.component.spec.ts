import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { PermissionService } from '../../../services/authentication/permission.service';
import { ReportingService } from '../../../services/report/reporting.service';
import { TopDiagnosesComponent } from './top-diagnoses.component';

describe('TopDiagnosesComponent dashboard report links', () => {
  for (const { name, params, filters } of [
    { name: 'hospital', params: { hospital_ids: '9', group_by: 'destination' }, filters: { hospital_ids: [9], group_by: 'destination' } },
    { name: 'gender in a month', params: { gender: 'female', group_by: 'gender', dashboard_gender: '1' }, filters: {
      gender: 'female', group_by: 'gender', dashboard_gender: true,
    } },
  ]) {
    it(`generates the selected ${name} report once the report filters load`, () => {
      const reporting = jasmine.createSpyObj('ReportingService', ['getDefinitions', 'getFilterOptions', 'generate']);
      reporting.getDefinitions.and.returnValue(of({ data: [{
        key: 'referrals_by_hospital',
        filters: ['referral_hospital', 'gender', 'group_by'],
        group_by: [{ value: 'destination' }, { value: 'gender' }],
      }] }));
      reporting.getFilterOptions.and.returnValue(of({ data: {} }));
      reporting.generate.and.returnValue(of({ data: {} }));
      const dates = { start_date: '2024-02-01', end_date: '2024-02-29' };

      TestBed.configureTestingModule({
        imports: [TopDiagnosesComponent],
        providers: [
          { provide: ReportingService, useValue: reporting },
          { provide: PermissionService, useValue: { parmissionMatched: () => true } },
          { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({
            report_type: 'referrals_by_hospital', auto_generate: '1', ...dates, ...params,
          }) } } },
        ],
      }).overrideComponent(TopDiagnosesComponent, { set: { template: '', imports: [] } });
      const fixture = TestBed.createComponent(TopDiagnosesComponent);
      fixture.detectChanges();

      expect(reporting.generate).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        report_type: 'referrals_by_hospital', ...dates, ...filters,
      }));
    });
  }
});
