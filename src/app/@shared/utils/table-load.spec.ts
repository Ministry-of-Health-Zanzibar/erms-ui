import { Subject } from 'rxjs';
import { TableLoad } from './table-load';

describe('TableLoad', () => {
  it('keeps only the latest request active and releases loading on success', () => {
    const table = new TableLoad();
    const older = new Subject<string>();
    const latest = new Subject<string>();
    const received: string[] = [];
    const cancelled = older.pipe(table.latest()).subscribe(value => received.push(value));
    latest.pipe(table.latest()).subscribe(value => received.push(value));

    expect(cancelled.closed).toBeTrue();
    expect(table.loading).toBeTrue();

    older.next('outdated');
    latest.next('current');
    latest.complete();

    expect(received).toEqual(['current']);
    expect(table.loading).toBeFalse();
  });

  it('releases loading after failure and clears the error on retry', () => {
    const table = new TableLoad();
    const request = new Subject<string>();
    request.pipe(table.latest()).subscribe({ error: () => undefined });
    request.error(new Error('Request failed'));

    expect(table.loading).toBeFalse();
    expect(table.error).toBe('Request failed');

    const retry = new Subject<string>();
    retry.pipe(table.latest()).subscribe();
    expect(table.loading).toBeTrue();
    expect(table.error).toBe('');
    retry.complete();
  });
});
