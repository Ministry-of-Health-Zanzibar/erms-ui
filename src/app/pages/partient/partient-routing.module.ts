import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { hospitalHistoryDialog, patientHistoryDialog, patientHistoryTableDialog } from '../record-dialog-route';

const routes: Routes = [
  {
    path: 'top-diagnoses',
    loadComponent: () => import('./top-diagnoses/top-diagnoses.component').then(c => c.TopDiagnosesComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./viewpartient/viewpartient.component').then(
        (c) => c.ViewpartientComponent
      ),
  },
  {
    path: 'insurances0000011111',
    loadComponent: () =>
      import('./viewinsurances/viewinsurances.component').then(
        (c) => c.ViewinsurancesComponent
      ),
  },
  {
    path: 'more/:id',
    loadComponent: () =>
      import('./displaymoredata/displaymoredata.component').then(
        (c) => c.DisplaymoredataComponent
      ),
  },
  {
    path: 'referralreport0990',
    loadComponent: () =>
      import('./referralrangereport/referralrangereport.component').then(
        (c) => c.ReferralrangereportComponent
      ),
  },
  {
    path: 'searchreport99990000',
    loadComponent: () =>
      import('./referralsearchreport/referralsearchreport.component').then(
        (c) => c.ReferralsearchreportComponent
      ),
  },
  {
    path: 'bodylist',
    loadComponent: () =>
      import('./bodyform-list/bodyform-list.component').then(
        (c) => c.BodyformListComponent
      ),
  },
  {
    path: 'bodylist/:id',
    children: [hospitalHistoryDialog('history/:id')],
    loadComponent: () =>
      import('./body-list-more/body-list-more.component').then(
        (c) => c.BodyListMoreComponent
      ),
  },

  {
    // Keep the same list mounted for both existing patient URLs.
    path: '',
    children: [
      { path: 'partient', pathMatch: 'full', children: [] },
      patientHistoryTableDialog(),
    ],
    loadComponent: () =>
      import('./patiant/patiant.component').then((c) => c.PatiantComponent),
  },
  {
    path: 'patientfromhospital',
    children: [hospitalHistoryDialog(':id')],
    loadComponent:()=>import('./viewpatientfromhospital/viewpatientfromhospital.component').then(c=>c.ViewpatientfromhospitalComponent)

  },


  patientHistoryDialog('patient/:id', '/pages/patient/partient'),


   {
    path:'medical-history',
    loadComponent:() => import('./addmedicalhistory/addmedicalhistory.component').then(c=>c.AddmedicalhistoryComponent)

  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PartientRoutingModule {}
