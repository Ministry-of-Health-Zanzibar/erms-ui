import { isPlatformBrowser } from '@angular/common';
import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { defer, finalize } from 'rxjs';

export const BACKGROUND_REQUEST = new HttpContextToken(() => false);

@Injectable({ providedIn: 'root' })
export class RequestActivity {
  private pending = 0;
  private delay?: ReturnType<typeof setTimeout>;
  private readonly active = signal(false);
  readonly visible = this.active.asReadonly();

  begin(): void {
    if (++this.pending === 1) {
      // Avoid flashes for cached responses and fast requests.
      this.delay = setTimeout(() => this.active.set(true), 180);
    }
  }

  end(): void {
    if (--this.pending === 0) {
      clearTimeout(this.delay);
      this.active.set(false);
    }
  }
}

export const requestActivityInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.context.get(BACKGROUND_REQUEST) || !isPlatformBrowser(inject(PLATFORM_ID))) {
    return next(request);
  }
  const activity = inject(RequestActivity);
  return defer(() => {
    activity.begin();
    return next(request);
  }).pipe(finalize(() => activity.end()));
};
