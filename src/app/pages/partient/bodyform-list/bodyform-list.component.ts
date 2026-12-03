import { TableLoad } from '@shared/utils/table-load';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { TableRegionComponent, FormFieldDirective } from '@shared/ui';
import { CommonModule } from '@angular/common';
import { inject, Component, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MatAnchor,
  MatButton,
  MatIconButton,
  MatMiniFabButton,
} from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import {
  MatPaginator,
  MatPaginatorModule,
  PageEvent,
} from '@angular/material/paginator';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { EmrSegmentedModule, VDividerComponent } from '@elementar/components';
import { FeedbackService } from '@shared/services/feedback.service';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { Subject, takeUntil } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { PermissionService } from '../../../services/authentication/permission.service';
import { PartientService } from '../../../services/partient/partient.service';
import { Router } from '@angular/router';
import { MatSort } from '@angular/material/sort';
import { AddbodylistComponent } from '../addbodylist/addbodylist.component';
import { InsuranceComponent } from '../insurance/insurance.component';
import { environment } from '../../../../environments/environment.prod';
import {
  EmptyStateComponent,
  PageHeaderComponent,
  SectionCardComponent,
  TableToolbarComponent,
} from '@shared/ui';

@Component({
  selector: 'app-bodyform-list',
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
    VDividerComponent,
    MatTooltip,
    MatSlideToggleModule,
    FormsModule,
    MatButton,
    EmrSegmentedModule,
    EmptyStateComponent,
    PageHeaderComponent,
    SectionCardComponent,
    TableToolbarComponent,
  ],
  templateUrl: './bodyform-list.component.html',
  styleUrl: './bodyform-list.component.scss',
})
export class BodyformListComponent {
  readonly tableLoad = new TableLoad();

  private readonly uiFeedback = inject(FeedbackService);
  public documentUrl = environment.fileUrl;
  private readonly onDestroy = new Subject<void>();
  loading: boolean = false;
  errorMessage = '';
  totalItems = 0;
  pageSize = 10;
  currentPage = 1;
  searchTerm = '';
  private readonly searchChanged = new Subject<string>();

  constructor(
    public permission: PermissionService,
    private userService: PartientService,
    private dialog: MatDialog,

    private router: Router,
  ) {}

  displayedColumns: string[] = [
    'id',
    'reference_number',
    'board_type',
    'no_of_patients',
    'pdf',
    'action',
    'action2',
  ];
  dataSource: MatTableDataSource<any> = new MatTableDataSource();

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  ngOnInit(): void {
    this.searchChanged
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.onDestroy))
      .subscribe(() => {
        this.currentPage = 1;
        this.userPetient();
      });
    this.userPetient();
  }

  ngAfterViewInit(): void {
    this.dataSource.sort = this.sort;
  }

  ngOnDestroy(): void {
    this.onDestroy.next();
    this.onDestroy.complete();
  }
  renew() {
    this.userPetient();
  }

  userPetient() {
    this.loading = true;
    this.errorMessage = '';
    this.userService
      .getBodyList({
        page: this.currentPage,
        per_page: this.pageSize,
        search: this.searchTerm,
      })
      .pipe(this.tableLoad.latest(), takeUntil(this.onDestroy))
      .subscribe(
        (response: any) => {
          this.loading = false;
          if (response.data) {
            this.dataSource.data = response.data;
            this.dataSource.sort = this.sort;
            this.totalItems = response.meta?.total ?? response.data.length;
          } else {

          }
        },
        (error) => {
          this.loading = false;
          this.errorMessage = error?.error?.message || 'Unable to load medical board records. Please try again.';
        }
      );
  }

  applyFilter(event: Event) {
    this.searchTerm = (event.target as HTMLInputElement).value.trim();
    this.searchChanged.next(this.searchTerm);
  }

  pageChanged(event: PageEvent): void {
    this.currentPage = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.userPetient();
  }

  viewPDF(element: any) {
    if (element?.patient_list_file) {
      const url = this.documentUrl + element.patient_list_file;
      window.open(url, '_blank');
    }
  }

  addPatient() {
    let config = new MatDialogConfig();
    config.disableClose = false;
    config.role = 'dialog';

    const dialogRef = this.dialog.open(AddbodylistComponent, config);
    dialogRef.afterClosed().subscribe((result) => {
      this.userPetient();
    });
  }

  updatePatient(data: any) {
    let config = new MatDialogConfig();
    config.disableClose = false;
    config.role = 'dialog';
    config.data = { data: data };

    const dialogRef = this.dialog.open(AddbodylistComponent, config);
    dialogRef.afterClosed().subscribe((result) => {
      this.userPetient();
    });
  }

  // Call this from the template on toggle
  confirmBlock(patient: any) {
    const isDeleted = !!patient.deleted_at;
    const action = isDeleted ? 'Unblock' : 'Delete';

    this.uiFeedback.fire({
      title: `Are you sure you want to ${action.toLowerCase()} this patient?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: `Yes, ${action.toLowerCase()} it!`,
    }).then((result) => {
      if (result.isConfirmed) {
        this.blockPatient(patient, isDeleted);
      }
    });
  }

  blockPatient(data: any, deleted: any): void {
    if (deleted) {
      this.userService
        .unblockPatient(data?.patient_list_id)
        .subscribe((response) => {
          if (response.statusCode == 200) {
            this.uiFeedback.fire({
              title: 'Success',
              text: response.message,
              icon: 'success',
              confirmButtonColor: '#4690eb',
              confirmButtonText: 'Continue',
            });
            this.userPetient();
          } else {
            this.uiFeedback.fire({
              title: 'Error',
              text: response.message,
              icon: 'error',
              confirmButtonColor: '#4690eb',
              confirmButtonText: 'Continue',
            });
          }
        });
    } else {
      this.userService
        .deletePatient(data?.patient_list_id)
        .subscribe((response) => {
          if (response.statusCode == 200) {
            this.uiFeedback.fire({
              title: 'Success',
              text: response.message,
              icon: 'success',
              confirmButtonColor: '#4690eb',
              confirmButtonText: 'Continue',
            });
            this.userPetient();
          } else {
            this.uiFeedback.fire({
              title: 'Error',
              text: response.message,
              icon: 'error',
              confirmButtonColor: '#4690eb',
              confirmButtonText: 'Continue',
            });
          }
        });
    }
  }

  getPatient(id: any) {
    let config = new MatDialogConfig();
    config.disableClose = false;
    config.role = 'dialog';
    config.maxWidth = '100vw';
    config.maxHeight = '100vh';
    config.width = '850px';
    config.panelClass = 'full-screen-modal';
    config.data = { id: id };

    const dialogRef = this.dialog.open(InsuranceComponent, config);

    dialogRef.afterClosed().subscribe((result) => {
      this.userPetient();
    });
  }

  displayMoreData(data: any) {
    const id = data.patient_list_id;
    this.router.navigate(['/pages/patient/bodylist', id]);
  }
}
