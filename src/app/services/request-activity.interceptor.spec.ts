import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { RequestActivity, BACKGROUND_REQUEST, requestActivityInterceptor } from './request-activity.interceptor';
import { httpCacheInterceptor } from './http-cache.interceptor';
import { tableDataContext } from './table-data-context';
import { TableRegionComponent } from '@shared/ui/table-region/table-region.component';

describe('Request progress', () => {
  let activity: RequestActivity;
  let http: HttpClient;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([requestActivityInterceptor, httpCacheInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    activity = TestBed.inject(RequestActivity);
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => requests.verify());

  it('tracks overlapping requests until the last completes or fails', fakeAsync(() => {
    http.get('/sample-table', {context: tableDataContext()}).subscribe();
    http.post('/sample-write', {}).subscribe({error: () => {}});
    expect(activity.visible()).toBeFalse();
    tick(200);
    expect(activity.visible()).toBeTrue();
    requests.expectOne('/sample-table').flush([]);
    expect(activity.visible()).toBeTrue();
    requests.expectOne('/sample-write').flush({}, {status: 500, statusText: 'Failed'});
    expect(activity.visible()).toBeFalse();
  }));

  it('does not flash on a quick response or background poll and clears on cancellation', fakeAsync(() => {
    http.get('/sample-poll', {context: new HttpContext().set(BACKGROUND_REQUEST, true)}).subscribe();
    http.post('/sample-fast', {}).subscribe();
    requests.expectOne('/sample-fast').flush({});
    tick(200);
    expect(activity.visible()).toBeFalse();
    const pending = http.get('/sample-slow', {context: tableDataContext()}).subscribe();
    const request = requests.expectOne('/sample-slow');
    tick(200);
    expect(activity.visible()).toBeTrue();
    pending.unsubscribe();
    expect(request.cancelled).toBeTrue();
    expect(activity.visible()).toBeFalse();
    requests.expectOne('/sample-poll').flush({});
  }));

  it('shows the shared spinner over table rows only while loading', () => {
    const fixture = TestBed.createComponent(TableRegionComponent);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"] svg')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Loading table');
    fixture.componentRef.setInput('loading', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
  });
});
