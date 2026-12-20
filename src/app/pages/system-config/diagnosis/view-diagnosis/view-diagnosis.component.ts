import { TableLoad } from '@shared/utils/table-load';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { CommonModule } from '@angular/common';
import { inject, Component } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { VDividerComponent } from '@elementar/components';
import { Subject, takeUntil } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { PermissionService } from '../../../../services/authentication/permission.service';
import { DiagnosisService } from '../../../../services/system-configuration/diagnosis.service';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { AddDiagnosisComponent } from '../add-diagnosis/add-diagnosis.component';
import { UploadDiagnosisComponent } from '../upload-diagnosis/upload-diagnosis.component';
import { FeedbackService } from '@shared/services/feedback.service';
import {
  EmptyStateComponent, FormFieldDirective, PageHeaderComponent,
  SectionCardComponent, TableRegionComponent, TableToolbarComponent,
} from '@shared/ui';

@Component({
  selector: 'app-view-diagnosis',
  standalone: true,
  imports: [
    TableRegionComponent,
    MatInputModule,
    MatFormFieldModule,
    FormFieldDirective,
    CommonModule,
    MatTableModule,
    MatPaginatorModule,
    MatIcon,
    MatButton,
    VDividerComponent,
    MatTooltip,
    MatSlideToggleModule,
    EmptyStateComponent,
    PageHeaderComponent,
    SectionCardComponent,
    TableToolbarComponent,
  ],
  templateUrl: './view-diagnosis.component.html',
  styleUrl: './view-diagnosis.component.scss'
})
export class ViewDiagnosisComponent {
  readonly tableLoad = new TableLoad();

  private readonly uiFeedback = inject(FeedbackService);

  private readonly onDestroy = new Subject<void>()
  private readonly searchChanged = new Subject<string>();
  totalItems = 0;
  pageSize = 25;
  currentPage = 1;
  searchTerm = '';

  displayedColumns: string[] = ['id','code','name','action'];
  dataSource: MatTableDataSource<any> = new MatTableDataSource();

  constructor(public permission: PermissionService,
    public diagnosisService: DiagnosisService,
    private route:Router,
    private dialog: MatDialog
    ){}

  ngOnInit(): void {
    this.searchChanged
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.onDestroy))
      .subscribe(() => {
        this.currentPage = 1;
        this.getDiagnosis();
      });
    this.getDiagnosis();
  }
  ngOnDestroy(): void {
    this.onDestroy.next()
    this.onDestroy.complete()
  }
  renew(){
    this.getDiagnosis();
  }

  getDiagnosis() {
    this.diagnosisService
      .getDiagnosises({
        page: this.currentPage,
        per_page: this.pageSize,
        search: this.searchTerm,
      })
      .pipe(this.tableLoad.latest(), takeUntil(this.onDestroy))
      .subscribe({
        next: (response: any) => {
          if (response.statusCode === 200) {
            const extractedData = response.data?.data || response.data || (Array.isArray(response) ? response : []);
            this.dataSource.data = extractedData;
            this.totalItems = response.meta?.total ?? response.data?.total ?? extractedData.length;
          }

          if (response.statusCode === 401) {
            this.route.navigateByUrl('/');
          }
        },
        error: error => console.error('Failed to load diagnoses.', error),
      });
  }

  applyFilter(event: Event) {
    this.searchTerm = (event.target as HTMLInputElement).value.trim();
    this.searchChanged.next(this.searchTerm);
  }

  pageChanged(event: PageEvent): void {
    this.currentPage = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.getDiagnosis();
  }

  addDiagnosis() {
    let config = new MatDialogConfig()
    config.disableClose = false
    config.role = 'dialog'
    config.maxWidth ='100vw'
    config.maxHeight = '100vh'
    config.width = '850px'
    config.panelClass = 'full-screen-modal'

    const dialogRef = this.dialog.open(AddDiagnosisComponent,config);

    dialogRef.afterClosed().subscribe(result => {
      this.getDiagnosis();
    });
  }

  downloadFile(filename: string): void {
    const link = document.createElement('a');
    link.href = `assets/file/${filename}`;
    link.download = filename;
    link.click();
  }

  uploadFile(): void {
    let config = new MatDialogConfig()
    config.disableClose = false
    config.role = 'dialog'
    config.maxWidth ='100vw'
    config.maxHeight = '100vh'
    config.width = '850px'
    config.panelClass = 'full-screen-modal'

    const dialogRef = this.dialog.open(UploadDiagnosisComponent,config);

    dialogRef.afterClosed().subscribe(result => {
      this.getDiagnosis();
    });
  }

  confirmBlock(data:any){
    var message;
    if(data.deleted_at){
      message = 'Are you sure you want to unblock'
    }
    else{
      message = 'Are you sure you want to block'
    }
    this.uiFeedback.fire({
      title: "Confirm",
      html: message + ' <b> ' + data.diagnosis_name + ' </b> ',
      icon: "warning",
      confirmButtonColor: "#4690eb",
      confirmButtonText: "Confirm",
      cancelButtonColor: "#D5D8DC",
      cancelButtonText: "Cancel",
      showCancelButton: true
    }).then((result) => {
      if (result.isConfirmed) {
        this.blockDiagnosis(data.uuid, data.deleted_at);
      }
      else{
        this.getDiagnosis();
      }
    });
  }

  blockDiagnosis(id: any, deleted: any): void{
    if(deleted){
      this.diagnosisService.unblockDiagnosis(id).subscribe(response=>{
        if(response.statusCode == 200){
          this.uiFeedback.fire({
            title: "Success",
            text: response.message,
            icon: "success",
            confirmButtonColor: "#4690eb",
            confirmButtonText: "Continue"
          });
          this.getDiagnosis();
        }else{
          this.uiFeedback.fire({
            title: "Error",
            text: response.message,
            icon: "error",
            confirmButtonColor: "#4690eb",
            confirmButtonText: "Continue"
          });
        }
      })
    }else{
      this.diagnosisService.deleteDiagnosis(id).subscribe(response=>{
        if(response.statusCode == 200){
          this.uiFeedback.fire({
            title: "Success",
            text: response.message,
            icon: "success",
            confirmButtonColor: "#4690eb",
            confirmButtonText: "Continue"
          });
          this.getDiagnosis()
        }else{
          this.uiFeedback.fire({
            title: "Error",
            text: response.message,
            icon: "error",
            confirmButtonColor: "#4690eb",
            confirmButtonText: "Continue"
          });
        }
      });
    }
  }
}
