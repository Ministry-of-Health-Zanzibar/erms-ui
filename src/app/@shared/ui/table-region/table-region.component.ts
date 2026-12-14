import { AfterContentInit, ChangeDetectionStrategy, Component, ContentChildren, EventEmitter, Input, Output, QueryList } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { configureTableSearch } from '@elementar/components';
import { LoadingStateComponent } from '../loading-state/loading-state.component';

@Component({
  selector: 'app-table-region',
  standalone: true,
  imports: [LoadingStateComponent, MatButtonModule, MatIconModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table-region.component.html',
  styleUrl: './table-region.component.scss',
})
export class TableRegionComponent implements AfterContentInit {
  @ContentChildren(MatTable, { descendants: true }) private tables!: QueryList<MatTable<unknown>>;

  @Input() loading = false;
  @Input() loadingLabel = 'Loading table…';
  @Input() refreshLabel = '';
  @Input() error = '';
  @Output() refreshed = new EventEmitter<void>();

  ngAfterContentInit(): void {
    this.tables.forEach(table => {
      const dataSource = table.dataSource;
      if (dataSource instanceof MatTableDataSource) {
        configureTableSearch(dataSource);
      }
    });
  }
}
