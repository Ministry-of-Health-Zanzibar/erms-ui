import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { httpCacheInterceptor } from './http-cache.interceptor';
import { tableDataContext } from './table-data-context';

describe('table data requests', () => {
  let http: HttpClient;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([httpCacheInterceptor])),
      provideHttpClientTesting(),
    ] });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => requests.verify());

  it('fetches fresh results and replaces the matching cached response', () => {
    const url = '/table-cache/refresh?page=3';
    http.get(url).subscribe();
    requests.expectOne(url).flush({ rows: ['old'] });

    const refreshed = jasmine.createSpy('refreshed');
    http.get(url, { context: tableDataContext() }).subscribe(refreshed);
    requests.expectOne(url).flush({ rows: ['new'] });
    expect(refreshed).toHaveBeenCalledOnceWith({ rows: ['new'] });

    const cached = jasmine.createSpy('cached');
    http.get(url).subscribe(cached);
    requests.expectNone(url);
    expect(cached).toHaveBeenCalledOnceWith({ rows: ['new'] });
  });

  it('keeps older responses from replacing the latest refresh in the cache', () => {
    const url = '/table-cache/out-of-order';
    http.get(url, { context: tableDataContext() }).subscribe();
    const older = requests.expectOne(url);
    http.get(url, { context: tableDataContext() }).subscribe();
    requests.expectOne(url).flush({ rows: ['new'] });
    older.flush({ rows: ['old'] });

    const cached = jasmine.createSpy('cached');
    http.get(url).subscribe(cached);
    requests.expectNone(url);
    expect(cached).toHaveBeenCalledOnceWith({ rows: ['new'] });
  });
});
