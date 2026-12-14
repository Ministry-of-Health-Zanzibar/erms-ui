import { MatTableDataSource } from '@angular/material/table';

export function configureTableSearch<T>(dataSource: MatTableDataSource<T>): void {
  dataSource.filterPredicate = (row, filter): boolean =>
    searchableText(row).includes(filter.trim().toLowerCase());
}

function searchableText(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().toLowerCase();
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '';
    }

    seen.add(value);
    const values = Array.isArray(value) ? value : Object.values(value);
    return values
      .map(item => searchableText(item, seen))
      .filter(Boolean)
      .join(' ');
  }

  return String(value).toLowerCase();
}
