import { defer, finalize, MonoTypeOperatorFunction, Subject, takeUntil, tap } from 'rxjs';
import { getApiErrorMessage } from './api-error';

export class TableLoad {
  loading = false;
  error = '';

  private active?: Subject<void>;

  latest<T>(): MonoTypeOperatorFunction<T> {
    return source => defer(() => {
      const previous = this.active;
      const current = new Subject<void>();
      this.active = current;
      previous?.next();
      previous?.complete();
      this.loading = true;
      this.error = '';

      return source.pipe(
        takeUntil(current),
        tap({ error: error => this.error = getApiErrorMessage(error, 'Unable to load the table.') }),
        finalize(() => {
          current.complete();
          if (this.active === current) {
            this.active = undefined;
            this.loading = false;
          }
        }),
      );
    });
  }
}
