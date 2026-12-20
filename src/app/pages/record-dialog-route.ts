import { Location } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, Type, ViewContainerRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Route, Router } from '@angular/router';

// One flag per routed dialog, retained through Escape, backdrop and browser Back.
export function injectRecordChangeHandler(): () => void {
  const data = inject<{ onRecordChanged: () => void }>(MAT_DIALOG_DATA, { optional: true });
  return data?.onRecordChanged ?? (() => {});
}

// Keep the list mounted while the child route owns the dialog. The injected
// ActivatedRoute in the detail component still supplies its ID and query type.
@Component({ standalone: true, template: '' })
class RecordDialogRouteComponent implements OnInit {
  changed = false;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly dialog = inject(MatDialog);
  private readonly container = inject(ViewContainerRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly previous = this.router.getCurrentNavigation()?.previousNavigation?.finalUrl;

  ngOnInit(): void {
    const { record, fallback } = this.route.snapshot.data;
    const ref = this.dialog.open(record as Type<unknown>, {
      viewContainerRef: this.container,
      data: { onRecordChanged: () => this.changed = true },
      panelClass: 'record-details-dialog',
      width: 'min(1200px, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      height: 'min(940px, calc(100dvh - 2rem))',
      maxHeight: '100dvh',
      autoFocus: 'first-heading',
      restoreFocus: true,
      closeOnNavigation: false,
    });

    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const parent = fallback || this.router.createUrlTree(
        [this.route.snapshot.url.map(() => '..').join('/')],
        { relativeTo: this.route, queryParamsHandling: 'merge', queryParams: { type: null } },
      );
      if (this.previous && this.previous.toString() === parent.toString()) {
        this.location.back();
      } else {
        // A bookmarked record has no originating list in browser history.
        void this.router.navigateByUrl(parent, { replaceUrl: true });
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }
}

export function hospitalHistoryDialog(path: string): Route {
  return {
    path, component: RecordDialogRouteComponent,
    resolve: { record: () => import('./partient/viewpatientfromhospitalbyid/viewpatientfromhospitalbyid.component')
      .then(m => m.ViewpatientfromhospitalbyidComponent) },
  };
}

export function patientHistoryDialog(path: string, fallback?: string): Route {
  return {
    path, component: RecordDialogRouteComponent, data: { fallback },
    resolve: { record: () => import('./partient/patient-details/patient-details.component')
      .then(m => m.PatientDetailsComponent) },
  };
}

export function patientHistoryTableDialog(): Route {
  return {
    path: 'patient-table/:id', component: RecordDialogRouteComponent,
    data: { fallback: '/pages/patient/partient' },
    children: [patientHistoryDialog('history/:id')],
    resolve: { record: () => import('./partient/patient-history-table/patient-history-table.component')
      .then(m => m.PatientHistoryTableComponent) },
  };
}

export function referralDetailsDialog(): Route {
  return {
    path: 'more/:id', component: RecordDialogRouteComponent,
    resolve: { record: () => import('./referrals/referral-details/referral-details.component')
      .then(m => m.ReferralDetailsComponent) },
  };
}

export function individualReportDialog(): Route {
  return {
    path: 'individual-report/:id', component: RecordDialogRouteComponent,
    resolve: { record: () => import('./referrals/individualreport/individualreport.component')
      .then(m => m.IndividualreportComponent) },
  };
}

export function followUpRecordsDialog(): Route {
  return {
    path: 'view-follow-up/:id', component: RecordDialogRouteComponent,
    resolve: { record: () => import('./referrals/followup/view-follow-up/view-follow-up.component')
      .then(m => m.ViewFollowUpComponent) },
  };
}
