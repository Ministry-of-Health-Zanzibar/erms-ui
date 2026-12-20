import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApexChart, NgApexchartsModule } from 'ng-apexcharts';
import { of } from 'rxjs';
import { StatisticalService } from '../../../services/report/statistical.service';
import { GraphreportService } from '../../../services/accountants/graphreport.service';
import { PermissionService } from '../../../services/authentication/permission.service';
import { ReferralDashboardComponent } from './referral-dashboard.component';

describe('ReferralDashboardComponent', () => {
  let component: ReferralDashboardComponent;
  let fixture: ComponentFixture<ReferralDashboardComponent>;
  let dashboard: jasmine.SpyObj<StatisticalService>;
  let reports: jasmine.SpyObj<GraphreportService>;
  let router: jasmine.SpyObj<Router>;
  let permission: jasmine.SpyObj<PermissionService>;

  const phases = [
    ['reviewed', 1, 'Awaiting Medical Board', 20],
    ['assigned', 2, 'Assigned to Board Meeting', 40],
    ['requested', 3, 'Awaiting DCS Approval', 60],
    ['approved', 4, 'Approved by DCS', 80],
    ['confirmed', 5, 'Confirmed', 100],
    ['rejected', 0, 'Rejected', 0],
    ['boarded_out', 5, 'Boarded Out', 100],
  ];
  const summary = () => ({ data: { medical_history: {
    total: 9, tracked_total: 7, untracked_total: 2, under_review: 6, confirmed: 1, boarded_out: 1,
    statuses: phases.map(([status, stage, label, progress]) => ({ status, stage, label, progress_percentage: progress, count: 1, case_percentage: 100 / 7 })),
    untracked_statuses: [{ status: 'pending', label: 'Legacy submission', count: 2 }],
  } } });

  beforeEach(async () => {
    dashboard = jasmine.createSpyObj('StatisticalService', ['getCaseStatusTracking']);
    dashboard.getCaseStatusTracking.and.returnValue(of(summary()));
    reports = jasmine.createSpyObj('GraphreportService', [
      'getReportreferralByHospital', 'getReportreferralreferralsByReason', 'getMonthRefferalByGender',
    ]);
    router = jasmine.createSpyObj('Router', ['navigate']);
    permission = jasmine.createSpyObj('PermissionService', ['parmissionMatched']);
    permission.parmissionMatched.and.returnValue(true);
    await TestBed.configureTestingModule({
      imports: [ReferralDashboardComponent],
      providers: [
        { provide: StatisticalService, useValue: dashboard },
        { provide: GraphreportService, useValue: reports },
        { provide: Router, useValue: router },
        { provide: PermissionService, useValue: permission },
      ],
    })
    .overrideComponent(ReferralDashboardComponent, { remove: { imports: [NgApexchartsModule] }, add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] } })
    .compileComponents();
    
    fixture = TestBed.createComponent(ReferralDashboardComponent);
    component = fixture.componentInstance;
    spyOn<any>(component, 'queueSecondaryDashboardLoads');
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  async function expectPieToFit(card: HTMLElement, data: ReferralDashboardComponent['hospitalPie'], chartOptions: ApexChart, labelsWrap = false): Promise<void> {
    const legend = card.querySelector('.referral-pie-legend')!;
    const chart = card.querySelector<HTMLElement>('.referral-pie-chart')!;
    const labels = Array.from(legend.querySelectorAll('.referral-pie-label'));
    expect(chartOptions.width).toBe('100%');

    for (const width of [300, 480, 650]) {
      card.style.width = `${width}px`;
      const pie = new window.ApexCharts(chart, {
        chart: { type: 'pie', width: chartOptions.width, height: chartOptions.height, animations: { enabled: false } },
        series: data.series,
        labels: data.labels,
        legend: component.pieLegend,
        colors: data.colors,
      });
      try {
        await pie.render();
        const cardBounds = card.getBoundingClientRect();
        const legendBounds = legend.getBoundingClientRect();
        const chartBounds = chart.getBoundingClientRect();
        const svgBounds = chart.querySelector('.apexcharts-svg')!.getBoundingClientRect();
        expect(svgBounds.width).toBeLessThanOrEqual(chartBounds.width + 1);
        expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
        if (width < 650) {
          expect(legendBounds.top).toBeGreaterThanOrEqual(chartBounds.bottom);
        } else {
          expect(legendBounds.left).toBeGreaterThanOrEqual(chartBounds.right);
        }
        for (const label of labels) {
          const range = document.createRange();
          range.selectNodeContents(label);
          const lines = Array.from(range.getClientRects());
          expect(lines.length).toBeGreaterThan(labelsWrap ? 1 : 0);
          for (const line of lines) {
            expect(line.left).toBeGreaterThanOrEqual(cardBounds.left);
            expect(line.right).toBeLessThanOrEqual(cardBounds.right);
            expect(line.bottom).toBeLessThanOrEqual(cardBounds.bottom);
          }
        }
      } finally {
        pie.destroy();
      }
    }
  }

  it('keeps full hospital names in the card at narrow and wide sizes', async () => {
    const longName = 'Muhimbili National Hospital Center for Specialist Clinical Services and Rehabilitation';
    const longWord = 'InternationalHospital'.repeat(8);
    reports.getReportreferralByHospital.and.returnValue(of({
      hospitals: [
        { hospital_id: 1, hospital_name: longName, referrals_count: 3 },
        { hospital_id: 2, hospital_name: longWord, referrals_count: 0 },
      ],
    }));

    component.getReferralSummary();
    fixture.detectChanges();

    const card: HTMLElement = fixture.nativeElement.querySelector('[aria-labelledby="hospital-referrals-heading"]');
    const labels = Array.from(card.querySelectorAll('.referral-pie-label'));
    expect(labels.map(label => label.textContent?.trim())).toEqual([longName, longWord]);
    expect(card.querySelectorAll('.referral-pie-count')[1].textContent?.trim()).toBe('0');
    await expectPieToFit(card, component.hospitalPie, component.hospitalPieChart, true);

    const buttons = card.querySelectorAll<HTMLButtonElement>('.referral-pie-legend-row');
    buttons[1].click();
    expect(router.navigate).toHaveBeenCalledWith(['/pages/patient/top-diagnoses'], { queryParams: jasmine.objectContaining({
      report_type: 'referrals_by_hospital', auto_generate: '1', hospital_ids: '2', group_by: 'destination',
    }) });
    component.hospitalPieChart.events!.dataPointSelection!(null, null, { dataPointIndex: 0 });
    expect(router.navigate.calls.mostRecent().args[1]?.queryParams?.['hospital_ids']).toBe('1');
  });

  it('fits the gender legend and opens the selected gender report', async () => {
    reports.getReportreferralByHospital.and.returnValue(of({
      hospitals: [{ hospital_id: 1, hospital_name: 'Test Hospital', referrals_count: 5 }],
    }));
    reports.getReportreferralreferralsByReason.and.returnValue(of({ Male: 12, Female: 0 }));
    component.getReferralSummary();
    component.getReferralSummaryByReason();
    fixture.detectChanges();

    const card: HTMLElement = fixture.nativeElement.querySelector('[aria-labelledby="gender-referrals-heading"]');
    const labels = Array.from(card.querySelectorAll('.referral-pie-label'));
    const counts = Array.from(card.querySelectorAll('.referral-pie-count'));
    expect(labels.map(label => label.textContent?.trim())).toEqual(['Male', 'Female']);
    expect(counts.map(count => count.textContent?.trim())).toEqual(['12', '0']);
    await expectPieToFit(card, component.genderPie, component.genderPieChart);

    card.querySelector<HTMLButtonElement>('button.referral-pie-legend-row')!.click();
    expect(router.navigate).toHaveBeenCalledWith(['/pages/patient/top-diagnoses'], { queryParams: jasmine.objectContaining({
      report_type: 'referrals_by_hospital', auto_generate: '1', gender: 'male', group_by: 'gender', dashboard_gender: '1',
    }) });
    expect(component.genderPie.series).toEqual([12, 0]);
    expect(component.hospitalPie.series).toEqual([5]);
  });

  it('opens a monthly report by month label or gender segment', async () => {
    reports.getMonthRefferalByGender.and.returnValue(of({ data: [
      { month: '2024-02', male_referrals: 0, female_referrals: 2 },
      { month: '2024-03', male_referrals: 0, female_referrals: 0 },
    ] }));
    component.fetchReferralByMonth();
    fixture.detectChanges();

    const options = component.barChartOptions;
    const host: HTMLElement = fixture.nativeElement.querySelector('.referral-monthly-chart');
    host.style.display = 'block';
    host.style.width = '480px';
    const chart = new window.ApexCharts(host, {
      chart: { ...options.chart, animations: { enabled: false } }, series: options.series, xaxis: options.xaxis,
    });
    try {
      await chart.render();
      const month = host.querySelector<SVGElement>('.apexcharts-xaxis-label[role="button"]')!;
      expect(month.getAttribute('tabindex')).toBe('0');
      month.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(router.navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({
        report_type: 'referrals_by_hospital', auto_generate: '1', dashboard_gender: '1',
        start_date: '2024-02-01', end_date: '2024-02-29', gender: undefined,
      }));

      const bar = host.querySelector<SVGElement>('.apexcharts-bar-area[role="button"]')!;
      bar.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      expect(router.navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({
        start_date: '2024-02-01', end_date: '2024-02-29', gender: 'female',
      }));

      options.chart.events.xAxisLabelClick(null, null, { labelIndex: 1 });
      expect(router.navigate.calls.mostRecent().args[1]?.queryParams?.['start_date']).toBe('2024-03-01');
    } finally {
      chart.destroy();
    }
  });

  it('uses all five exact workflow names and separate terminal outcomes', () => {
    const labels = Array.from(fixture.nativeElement.querySelectorAll('.stage-title-row strong')).map((element: any) => element.textContent.trim());
    expect(labels).toEqual(phases.map(phase => phase[2] as string));
    expect(component.dashboardData.medical_history.statuses[3].stage).toBe(4);
    expect(component.dashboardData.medical_history.statuses[3].progress_percentage).toBe(80);
    expect((component as any).caseWorkflowChart.options.animation).toBeFalse();
  });

  it('keeps legacy cases outside the stage list without losing them from totals', () => {
    const history = component.dashboardData.medical_history;
    expect(history.total).toBe(history.tracked_total + history.untracked_total);
    expect(history.statuses.some((item: any) => item.status === 'pending')).toBeFalse();
    expect(fixture.nativeElement.querySelector('.tracking-untracked').textContent).toContain('Legacy submission: 2');
    expect((component as any).caseWorkflowChart.data.datasets[0].data.reduce((sum: number, value: number) => sum + value, 0)).toBe(7);
  });

  it('opens the DCS-approved report with the existing approved status code', () => {
    fixture.nativeElement.querySelectorAll('.stage-summary-item')[3].click();
    expect(router.navigate).toHaveBeenCalledWith(['/pages/patient/top-diagnoses'], {
      queryParams: jasmine.objectContaining({ patient_history_status: 'approved', report_type: 'case_workflow' }),
    });
  });

  it('keeps a separate report link for legacy submissions', () => {
    fixture.nativeElement.querySelector('.tracking-untracked button').click();
    expect(router.navigate).toHaveBeenCalledWith(['/pages/patient/top-diagnoses'], {
      queryParams: jasmine.objectContaining({ patient_history_status: 'pending' }),
    });
  });

  it('also separates pending counts if an older API response arrives during deployment', () => {
    const response: any = summary();
    delete response.data.medical_history.untracked_statuses;
    delete response.data.medical_history.untracked_total;
    response.data.medical_history.statuses.unshift({ status: 'pending', count: 2, label: 'Submitted' });
    dashboard.getCaseStatusTracking.and.returnValue(of(response));
    component.loadDashboardStatistics();
    expect(component.dashboardData.medical_history.untracked_total).toBe(2);
    expect(component.dashboardData.medical_history.statuses).toHaveSize(7);
    expect(component.dashboardData.medical_history.untracked_statuses[0].label).toBe('Legacy submission');
  });

  it('preserves report permissions and explicitly refreshes cached counts', () => {
    permission.parmissionMatched.and.returnValue(false);
    component.openCaseReport('approved');
    expect(router.navigate).not.toHaveBeenCalled();
    component.loadDashboardStatistics(true);
    expect(dashboard.getCaseStatusTracking).toHaveBeenCalledWith({ include_archived: false, refresh: true });
  });
});
