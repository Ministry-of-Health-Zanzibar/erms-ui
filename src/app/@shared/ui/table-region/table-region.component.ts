import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LoadingStateComponent } from '../loading-state/loading-state.component';

@Component({
  selector: 'app-table-region',
  standalone: true,
  imports: [LoadingStateComponent, MatButtonModule, MatIconModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table-region.component.html',
  styleUrl: './table-region.component.scss',
})
export class TableRegionComponent {
  @Input() loading = false;
  @Input() loadingLabel = 'Loading table…';
  @Input() refreshLabel = '';
  @Input() error = '';
  @Output() refreshed = new EventEmitter<void>();
}
