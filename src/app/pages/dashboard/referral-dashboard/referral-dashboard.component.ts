import { TableLoad } from '@shared/utils/table-load';
import { LoadingStateComponent, TableRegionComponent } from '@shared/ui';

import { ChangeDetectorRef, Component, ElementRef, inject, NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { PermissionService } from '../../../services/authentication/permission.service';
import { Subject, takeUntil } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { NgApexchartsModule } from 'ng-apexcharts';
import { StatisticalService } from '../../../services/report/statistical.service';
import { GraphreportService } from '../../../services/accountants/graphreport.service';
import { ArcElement, Chart, DoughnutController, Legend, Title, Tooltip } from 'chart.js';
import { patientHistoryStatusLabel } from '@shared/utils/patient-history-status';

// This dashboard only uses a doughnut chart, so avoid registering the complete
// Chart.js library during the initial dashboard load.
Chart.register(DoughnutController, ArcElement, Legend, Title, Tooltip);

const PATIENT_WORKFLOW_COLORS = [
  '#4a90e2',
  '#c0504d',
  '#9bbb59',
  '#2cb7a9',
  '#8064a2',
  '#f4b183',
  '#7f8c8d',
  '#5b9bd5',
];

const caseWorkflowCenterTextPlugin = {
  id: 'caseWorkflowCenterText',
  afterDraw(chart: any) {
    const dataset = chart.data.datasets?.[0];
    const values = (dataset?.data ?? []).map((value: unknown) => Number(value) || 0);
    const total = values.reduce((sum: number, value: number) => sum + value, 0);
    const firstArc = chart.getDatasetMeta(0)?.data?.[0];

    if (!firstArc) {
      return;
    }

    const { ctx } = chart;
    const centerX = firstArc.x;
    const centerY = firstArc.y;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = getComputedStyle(document.documentElement)
      .getPropertyValue('--rms-text')
      .trim() || '#334155';
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText(total.toLocaleString(), centerX, centerY - 7);
    ctx.font = '600 11px Arial, sans-serif';
    ctx.fillText('Tracked cases', centerX, centerY + 15);
    ctx.restore();
  },
};

const caseWorkflowOutsideLabelsPlugin = {
  id: 'caseWorkflowOutsideLabels',
  afterDraw(chart: any) {
    const dataset = chart.data.datasets?.[0];
    const labels = chart.data.labels ?? [];
    const values = (dataset?.data ?? []).map((value: unknown) => Number(value) || 0);
    const total = values.reduce((sum: number, value: number) => sum + value, 0);
    const arcs = chart.getDatasetMeta(0)?.data ?? [];

    if (!arcs.length || !dataset) {
      return;
    }

    const chartArea = chart.chartArea;
    const leftItems: any[] = [];
    const rightItems: any[] = [];

    arcs.forEach((arc: any, index: number) => {
      if ((values[index] ?? 0) === 0 || chart.width < 440) return;
      const angle = (arc.startAngle + arc.endAngle) / 2;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const value = values[index] ?? 0;
      const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
      const item = {
        arc,
        index,
        side: cosine >= 0 ? 'right' : 'left',
        startX: arc.x + cosine * arc.outerRadius,
        startY: arc.y + sine * arc.outerRadius,
        elbowX: arc.x + cosine * (arc.outerRadius + 16),
        elbowY: arc.y + sine * (arc.outerRadius + 16),
        labelY: arc.y + sine * (arc.outerRadius + 22),
        label: `${labels[index] ?? 'Unknown'}: ${percentage}%`,
        color: dataset.backgroundColor[index] || '#64748b',
      };

      (item.side === 'right' ? rightItems : leftItems).push(item);
    });

    const lineHeight = 36;
    const minimumY = chartArea.top + 18;
    const maximumY = chartArea.bottom - 18;

    const distributeLabels = (items: any[]) => {
      if (!items.length) return;
      items.sort((first, second) => first.labelY - second.labelY);

      items.forEach((item, index) => {
        item.labelY = index === 0
          ? Math.max(minimumY, item.labelY)
          : Math.max(item.labelY, items[index - 1].labelY + lineHeight);
      });

      const overflow = items[items.length - 1].labelY - maximumY;
      if (overflow > 0) {
        items.forEach((item) => item.labelY -= overflow);
      }

      const underflow = minimumY - items[0].labelY;
      if (underflow > 0) {
        items.forEach((item) => item.labelY += underflow);
      }
    };

    distributeLabels(leftItems);
    distributeLabels(rightItems);

    const { ctx } = chart;
    ctx.save();
    ctx.font = '500 10px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;

    [...leftItems, ...rightItems].forEach((item) => {
      const isRight = item.side === 'right';
      const textX = isRight ? chartArea.right + 8 : chartArea.left - 8;
      const lineEndX = isRight ? textX - 4 : textX + 4;

      ctx.strokeStyle = item.color;
      ctx.beginPath();
      ctx.moveTo(item.startX, item.startY);
      ctx.lineTo(item.elbowX, item.elbowY);
      ctx.lineTo(lineEndX, item.labelY);
      ctx.stroke();

      ctx.fillStyle = getComputedStyle(document.documentElement)
        .getPropertyValue('--rms-text')
        .trim() || '#334155';
      ctx.textAlign = isRight ? 'left' : 'right';
      // Keep the full workflow names readable within the sample chart's
      // existing width instead of growing the dashboard card.
      const availableWidth = Math.max(40, isRight ? chart.width - textX - 4 : textX - 4);
      const lines: string[] = [];
      let line = '';
      for (const word of item.label.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > availableWidth) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
      lines.forEach((text, index) => ctx.fillText(text, textX, item.labelY + (index - (lines.length - 1) / 2) * 12));
    });

    ctx.restore();
  },
};

import {
  ApexChart,
  ApexLegend,
  ApexTooltip,
} from 'ng-apexcharts';

type ReferralGender = 'male' | 'female';

interface ReferralReportFilters {
  group_by: 'destination' | 'gender' | 'month';
  hospital_ids?: string;
  gender?: ReferralGender;
  dashboard_gender?: '1';
  start_date?: string;
  end_date?: string;
}

interface ReferralPie {
  labels: string[];
  series: number[];
  colors: string[];
  reportFilters: ReferralReportFilters[];
}

@Component({
  standalone: true,
  imports: [
    LoadingStateComponent,
    TableRegionComponent,
    CommonModule,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatCheckboxModule,
    NgApexchartsModule,
  ],
  templateUrl: './referral-dashboard.component.html',
  styleUrls: ['./referral-dashboard.component.scss'],
})
export class ReferralDashboardComponent implements OnInit, OnDestroy {
  readonly tableLoad = new TableLoad();

  referral: any = {};
  dashboardData: any = {};
  workflowLoading = true;
  workflowError = false;
  @ViewChild('caseWorkflowChart') caseWorkflowCanvas?: ElementRef<HTMLCanvasElement>;
  private caseWorkflowChart?: Chart;
  private secondaryDashboardLoadTimer?: ReturnType<typeof setTimeout>;
  private secondaryReportsStarted = false;
  private readonly destroyed = new Subject<void>();
  private readonly caseRequestCancelled = new Subject<void>();
  private readonly platformId = inject(PLATFORM_ID);
  private readonly zone = inject(NgZone);
  readonly caseCards = [
    { key: 'total', label: 'Total cases', status: null, icon: 'folder_shared', style: 'metric-card--blue' },
    { key: 'under_review', label: 'Cases under review', status: 'under_review', icon: 'pending_actions', style: 'metric-card--amber' },
    { key: 'confirmed', label: 'Confirmed cases', status: 'confirmed', icon: 'task_alt', style: 'metric-card--green' },
    { key: 'boarded_out', label: 'Boarded-out cases', status: 'boarded_out', icon: 'assignment_turned_in', style: 'metric-card--teal' },
  ];

  get canViewCaseReports(): boolean {
    return this.permission.parmissionMatched(['View Report']);
  }

  // =========================
  // OTHER DIAGNOSES POPUP
  // =========================
  showOthersModal = false;
  othersData: any[] = [];
  othersLoading = false;
  othersError = '';

  constructor(
    private dashboardService: StatisticalService,
    private reportService: GraphreportService,
    private changeDetectorRef: ChangeDetectorRef,
    private router: Router,
    public permission: PermissionService,
  ) {}

  ngOnInit(): void {
    // Start the case report first because it drives the first chart shown on
    // the dashboard. Queue the heavier supporting reports after it has drawn.
    this.loadDashboardStatistics();
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
    this.caseRequestCancelled.complete();
    this.caseWorkflowChart?.destroy();

    if (this.secondaryDashboardLoadTimer) {
      clearTimeout(this.secondaryDashboardLoadTimer);
    }
  }

  // =========================
  // OPEN / CLOSE MODAL
  // =========================
  openOthersDiagnoses(): void {
    this.showOthersModal = true;
    this.othersData = [];
    this.refreshOtherDiagnoses();
  }

  refreshOtherDiagnoses(): void {
    this.othersLoading = true;
    this.othersError = '';

    this.reportService.getOtherDiagnosesList().pipe(this.tableLoad.latest()).subscribe({
      next: (res: any) => {
        this.othersData = res?.data || [];
        this.othersLoading = false;
      },
      error: (err) => {
        console.error('Error fetching other diagnoses:', err);
        this.othersLoading = false;
        this.othersError = err?.error?.message || 'Unable to load other diagnoses. Please try again.';
      },
    });
  }

  closeModal(): void {
    this.showOthersModal = false;
  }

  loadDashboardStatistics(refresh = false) {
    this.caseRequestCancelled.next();
    this.workflowLoading = true;
    this.workflowError = false;

    this.dashboardService.getCaseStatusTracking({ include_archived: false, refresh }).pipe(
      takeUntil(this.caseRequestCancelled), takeUntil(this.destroyed),
    ).subscribe({
      next: (response: any) => {
        const summary = response?.data?.medical_history ?? {};
        const statusRows = summary.statuses ?? [];
        const statuses = statusRows.filter((item: any) => item.status !== 'pending').map((item: any) => ({
          ...item,
          display_label: this.getDashboardStatusLabel(item.status, item.label),
        }));
        // Also handle an older API response during deployment: a legacy
        // submission remains visible, but never becomes a workflow stage.
        const untracked = summary.untracked_statuses ?? statusRows.filter((item: any) => item.status === 'pending' && Number(item.count) > 0)
          .map((item: any) => ({ ...item, label: patientHistoryStatusLabel(item.status) }));
        const trackedTotal = statuses.reduce((sum: number, item: any) => sum + (Number(item.count) || 0), 0);
        statuses.forEach((item: any) => item.case_percentage = trackedTotal ? Number(item.count) / trackedTotal * 100 : 0);

        this.dashboardData = {
          ...response?.data,
          medical_history: {
            ...summary,
            tracked_total: trackedTotal,
            untracked_total: summary.untracked_total ?? untracked.reduce((sum: number, item: any) => sum + (Number(item.count) || 0), 0),
            untracked_statuses: untracked,
            statuses,
          },
        };

        this.workflowLoading = false;

        // The canvas is created by the status-data *ngIf, so run one view update
        // before drawing the Chart.js sample chart.
        this.changeDetectorRef.detectChanges();
        this.renderCaseWorkflowChart(statuses);
        this.queueSecondaryDashboardLoads();
      },
      error: (err) => {
        this.workflowLoading = false;
        this.workflowError = true;
        console.error(err);
        this.queueSecondaryDashboardLoads();
      }
    });
  }

  private queueSecondaryDashboardLoads(): void {
    if (this.secondaryReportsStarted) {
      return;
    }
    this.secondaryReportsStarted = true;

    // Give the browser one paint for the case chart before starting the other
    // dashboard requests. This prevents their network and change-detection
    // work from making the first chart feel delayed.
    this.secondaryDashboardLoadTimer = setTimeout(() => {
      this.secondaryDashboardLoadTimer = undefined;
      this.getReferralSummary();
      this.getReferralSummaryByReason();
      this.fetchReferralByMonth();
      this.fetchReferralTrends();
    }, 0);
  }

  openCaseReport(status: string | null = null): void {
    if (!this.canViewCaseReports || this.workflowLoading || this.workflowError) return;
    this.router.navigate(['/pages/patient/top-diagnoses'], { queryParams: {
      report_type: 'case_workflow', auto_generate: '1',
      start_date: '1900-01-01',
      end_date: this.toCaseIsoDate(new Date()),
      patient_history_status: status,
      include_archived: '0',
    } });
  }

  private toCaseIsoDate(date: Date): string {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  private openReferralReport(filters: ReferralReportFilters): void {
    if (!this.canViewCaseReports) return;

    this.zone.run(() => this.router.navigate(['/pages/patient/top-diagnoses'], { queryParams: {
      report_type: 'referrals_by_hospital', auto_generate: '1',
      start_date: '1900-01-01', end_date: this.toCaseIsoDate(new Date()),
      ...filters,
    } }));
  }

  private renderCaseWorkflowChart(statuses: any[]): void {
    this.caseWorkflowChart?.destroy();

    const canvas = this.caseWorkflowCanvas?.nativeElement;
    if (!isPlatformBrowser(this.platformId) || !canvas || statuses.length === 0) {
      return;
    }

    const rootStyles = getComputedStyle(document.documentElement);
    const textColor = rootStyles.getPropertyValue('--rms-text').trim() || '#334155';
    const mutedColor = rootStyles.getPropertyValue('--rms-text-muted').trim() || '#64748b';

    this.caseWorkflowChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: statuses.map((item: any) => item.display_label),
        datasets: [
          {
            data: statuses.map((item: any) => Number(item.count) || 0),
            backgroundColor: statuses.map(
              (_item: any, index: number) => PATIENT_WORKFLOW_COLORS[index % PATIENT_WORKFLOW_COLORS.length],
            ),
            borderColor: '#ffffff',
            borderWidth: 2,
            hoverOffset: 5,
          },
        ],
      },
      options: {
        responsive: true,
        animation: false,
        maintainAspectRatio: false,
        cutout: '57%',
        radius: '76%',
        layout: {
          padding: { top: 20, right: canvas.parentElement!.clientWidth < 440 ? 12 : 116, bottom: 30, left: canvas.parentElement!.clientWidth < 440 ? 12 : 116 },
        },
        onResize: (chart, size) => {
          if (chart.options.layout) {
            const sidePadding = size.width < 440 ? 12 : 116;
            chart.options.layout.padding = { top: 20, right: sidePadding, bottom: 30, left: sidePadding };
          }
        },
        onClick: (_event, elements) => {
          if (elements.length) this.openCaseReport(statuses[elements[0].index].status);
        },
        plugins: {
          title: {
            display: true,
            text: 'Case Status Tracking',
            color: textColor,
            font: { size: 16, weight: 'bold' },
            padding: { bottom: 8 },
          },
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              color: mutedColor,
              usePointStyle: true,
              pointStyle: 'circle',
              boxWidth: 8,
              boxHeight: 8,
              padding: 12,
              font: { size: 10 },
            },
          },
          tooltip: {
            callbacks: {
              label: (context: any) => {
                const value = Number(context.raw) || 0;
                const total = statuses.reduce(
                  (sum: number, item: any) => sum + (Number(item.count) || 0),
                  0,
                );
                const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
                return ` ${context.label}: ${value} (${percentage}%)`;
              },
            },
          },
        },
      },
      plugins: [caseWorkflowCenterTextPlugin, caseWorkflowOutsideLabelsPlugin],
    });
  }

  private getDashboardStatusLabel(status: string, fallback: string): string {
    return patientHistoryStatusLabel(status, fallback);
  }

  // =========================
  // REFERRAL TRENDS
  // =========================
  fetchReferralTrends(): void {
    this.reportService.getAnalyticalReferalTrend().subscribe(
      (response) => {
        if (!response?.data) return;

        const categories: string[] = response.dates || [];
        const dataObj = response.data;

        const series = Object.keys(dataObj).map((key) => ({
          name: key,
          data: categories.map((month: string) => {
            const entry = dataObj[key].find(
              (i: any) => i.date === month,
            );
            return entry ? entry.total : 0;
          }),
        }));

        this.lineChartOptions = {
          ...this.lineChartOptions,
          series,
          xaxis: {
            ...this.lineChartOptions.xaxis,
            categories: categories.map((m) => this.formatMonth(m)),
          },
        };
      },
      (error) => {
        console.error('Error fetching referral trend:', error);
      },
    );
  }

  private formatMonth(month: string): string {
    const [year, m] = month.split('-');

    const names = [
      'Jan','Feb','Mar','Apr','May','Jun',
      'Jul','Aug','Sep','Oct','Nov','Dec',
    ];

    return `${names[+m - 1]} ${year}`;
  }

  // =========================
  // DASHBOARD DATA
  // =========================
  fetchData(): void {
    this.reportService.getCount().subscribe(
      (response) => {
        this.referral = response;
      },
      (error) => console.error(error),
    );
  }

  fetchReferralByMonth(): void {
    this.reportService.getMonthRefferalByGender().subscribe(
      (response) => {
        const chartData = response?.data || [];
        this.referralMonths = chartData.map((item: { month: string }) => item.month);

        const monthYearLabels = chartData.map((item: any) =>
          this.formatMonth(item.month)
        );
  
        const maleReferrals = chartData.map(
          (item: any) => item.male_referrals || 0
        );
  
        const femaleReferrals = chartData.map(
          (item: any) => item.female_referrals || 0
        );
  
        this.barChartOptions = {
          ...this.barChartOptions,
          series: [
            { name: 'Male', data: maleReferrals },
            { name: 'Female', data: femaleReferrals },
          ],
          xaxis: {
            ...this.barChartOptions.xaxis,
            categories: monthYearLabels,
          },
        };
      },
      (error) => console.error(error),
    );
  }

  // =========================
  // PIE CHARTS
  // =========================
  readonly hospitalPie: ReferralPie = {
    labels: [],
    series: [],
    colors: ['#1E88E5', '#43A047', '#FB8C00', '#E53935', '#8E24AA', '#3949AB', '#00897B', '#F4511E'],
    reportFilters: [],
  };

  readonly genderPie: ReferralPie = {
    labels: [],
    series: [],
    colors: ['#008FFB', '#00E396'],
    reportFilters: [],
  };

  readonly hospitalPieChart = this.referralPieChart(this.hospitalPie);
  readonly genderPieChart = this.referralPieChart(this.genderPie);
  pieLegend: ApexLegend = { show: false };
  pieTooltip: ApexTooltip = {
    y: {
      title: {
        formatter: name => name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
      },
    },
  };

  private referralPieChart(pie: ReferralPie): ApexChart {
    return {
      type: 'pie', height: 350, width: '100%',
      events: {
        dataPointSelection: (_event, _chart, point) => this.openPieReferralReport(pie, point.dataPointIndex),
      },
    };
  }

  openPieReferralReport(pie: ReferralPie, index: number): void {
    const filters = pie.reportFilters[index];
    if (filters) this.openReferralReport(filters);
  }

  getReferralSummary(): void {
    this.reportService.getReportreferralByHospital().subscribe(
      (data) => {
        if (!data) return;

        if (data.hospitals) {
          this.hospitalPie.labels = data.hospitals.map(hospital => hospital.hospital_name);
          this.hospitalPie.series = data.hospitals.map(hospital => hospital.referrals_count);
          this.hospitalPie.reportFilters = data.hospitals.map(hospital => ({
            group_by: 'destination', hospital_ids: String(hospital.hospital_id),
          }));
          return;
        }

        // Keep the chart available while an older API version is serving requests.
        const hospitalMap = {
          totalReferralsByLumumba: 'Lumumba Regional Hospital',
          totalReferralsByMuhimbiliOrthopaedicInstitute: 'Muhimbili Orthopaedic Institute',
          totalReferralsByJakayaKikweteCardiacInstitute: 'Jakaya Kikwete Cardiac Institute',
          totalReferralsByMuhimbiliNationalHospital: 'Muhimbili National Hospital',
          totalReferralsByOceanRoadCancerInstitute: 'Ocean Road Cancer Institute',
          totalReferralsByKilimanjaroChristianMedicalCentre: 'KCMC',
          totalReferralsByMadrasInstituteOfOrthopaedicsAndTraumatology: 'MIOT',
        };

        this.hospitalPie.labels = Object.values(hospitalMap);
        this.hospitalPie.series = Object.keys(hospitalMap).map(key => Number(data[key]) || 0);
        this.hospitalPie.reportFilters = [];
      },
      (error) => console.error(error),
    );
  }

  // =========================
  // GENDER PIE
  // =========================
  private readonly referralGenders: readonly ReferralGender[] = ['male', 'female'];

  getReferralSummaryByReason(): void {
    this.reportService.getReportreferralreferralsByReason().subscribe(
      (data) => {
        this.genderPie.labels = ['Male', 'Female'];
        this.genderPie.series = [Number(data.Male) || 0, Number(data.Female) || 0];
        this.genderPie.reportFilters = this.referralGenders.map(gender => ({
          group_by: 'gender', gender, dashboard_gender: '1',
        }));
      },
      (error) =>
        console.error('Error fetching referral summary by reason', error),
    );
  }

  // =========================
  // LINE CHART
  // =========================
  lineChartOptions: any = {
    series: [],
    chart: {
      type: 'line',
      height: 400,
      toolbar: { show: true },
      zoom: { enabled: true },
    },
    dataLabels: { enabled: false },
    stroke: { curve: 'smooth', width: 3 },
    xaxis: { categories: [] },
    yaxis: { title: { text: 'Referrals' } },
    colors: [
      '#008FFB','#FEB019','#00E396','#FF4560','#EC4899',
      '#7a6054ff','#2664a6ff','#D10CE8','#69d3ebff','#1E88E5',
    ],
    tooltip: { shared: true, intersect: false },
  };

  // =========================
  // BAR CHART
  // =========================
  private referralMonths: string[] = [];

  private openMonthlyReferralReport(monthIndex: number, seriesIndex?: number): void {
    const month = this.referralMonths[monthIndex];
    const today = this.toCaseIsoDate(new Date());
    if (!month || month > today.slice(0, 7)) return;

    const gender = seriesIndex === undefined ? undefined : this.referralGenders[seriesIndex];
    if (seriesIndex !== undefined && !gender) return;

    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = this.toCaseIsoDate(new Date(year, monthNumber, 0));
    this.openReferralReport({
      group_by: 'gender', dashboard_gender: '1', gender,
      start_date: `${month}-01`, end_date: lastDay < today ? lastDay : today,
    });
  }

  private enableMonthlyReportKeyboardActions(chart: { el: HTMLElement }): void {
    if (!this.canViewCaseReports) return;
    const todayMonth = this.toCaseIsoDate(new Date()).slice(0, 7);
    const enable = (target: SVGElement, monthIndex: number, seriesIndex?: number) => {
      const month = this.referralMonths[monthIndex];
      if (!month || month > todayMonth) return;

      const label = seriesIndex === undefined ? '' : `${this.barChartOptions.series[seriesIndex].name}, `;
      target.setAttribute('tabindex', '0');
      target.setAttribute('role', 'button');
      target.setAttribute('aria-label', `Open referral report for ${label}${this.formatMonth(month)}`);
      target.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        this.openMonthlyReferralReport(monthIndex, seriesIndex);
      };
    };

    chart.el.querySelectorAll<SVGElement>('.apexcharts-xaxis-label').forEach((label, index) => enable(label, index));
    chart.el.querySelectorAll<SVGElement>('.apexcharts-bar-area[j]').forEach(bar => {
      const month = Number(bar.getAttribute('j'));
      const series = Number(bar.closest('.apexcharts-series')?.getAttribute('data:realIndex') ?? -1);
      if (this.barChartOptions.series[series]?.data[month] > 0) enable(bar, month, series);
    });
  }

  barChartOptions: any = {
    series: [],
    chart: {
      type: 'bar', stacked: true, height: 350,
      events: {
        mounted: (chart: { el: HTMLElement }) => this.enableMonthlyReportKeyboardActions(chart),
        updated: (chart: { el: HTMLElement }) => this.enableMonthlyReportKeyboardActions(chart),
        xAxisLabelClick: (_event: unknown, _chart: unknown, point: { labelIndex: number }) =>
          this.openMonthlyReferralReport(point.labelIndex),
        dataPointSelection: (_event: unknown, _chart: unknown, point: { dataPointIndex: number; seriesIndex: number }) =>
          this.openMonthlyReferralReport(point.dataPointIndex, point.seriesIndex),
      },
    },
    xaxis: { categories: [] },
  };
}
