import {
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { finalize, Observable, of, shareReplay, tap } from 'rxjs';
import { TABLE_DATA_REQUEST } from './table-data-context';

/**
 * Keeps completed GET responses for the lifetime of the application and also
 * coalesces simultaneous requests for the same resource. Any write clears the
 * cache so screens cannot keep data that has just been changed.
 */
const getCache = new Map<string, Observable<HttpEvent<unknown>>>();
const tableRequests = new Map<string, symbol>();

export const httpCacheInterceptor: HttpInterceptorFn = (
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  if (request.headers.has('X-Skip-Cache')) {
    return next(request.clone({
      headers: request.headers.delete('X-Skip-Cache'),
    }));
  }

  if (request.method !== 'GET') {
    getCache.clear();
    tableRequests.clear();
    return next(request);
  }

  const cacheKey = [
    request.urlWithParams,
    request.headers.get('Authorization') ?? '',
  ].join('|');

  if (request.context.get(TABLE_DATA_REQUEST)) {
    const pending = Symbol();
    tableRequests.set(cacheKey, pending);
    return next(request).pipe(
      tap(event => {
        if (event instanceof HttpResponse && tableRequests.get(cacheKey) === pending) {
          getCache.set(cacheKey, of(event));
        }
      }),
      finalize(() => {
        if (tableRequests.get(cacheKey) === pending) {
          tableRequests.delete(cacheKey);
        }
      }),
    );
  }

  const cached = getCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const response = next(request).pipe(
    shareReplay({ bufferSize: 1, refCount: false }),
  );
  getCache.set(cacheKey, response);

  return response;
};
