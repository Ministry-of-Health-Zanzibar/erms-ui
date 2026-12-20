import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { FeedbackService } from '@shared/services/feedback.service';
import { ToolbarComponent } from './toolbar.component';

describe('Sidebar logout', () => {
  for (const confirmed of [false, true]) {
    it(confirmed ? 'signs out after confirmation' : 'keeps the session when cancelled', async () => {
      const confirm = jasmine.createSpy().and.resolveTo({isConfirmed: confirmed});
      const navigate = jasmine.createSpy();
      const clear = spyOn(Storage.prototype, 'clear');
      TestBed.configureTestingModule({
        imports: [ToolbarComponent],
        providers: [
          {provide: Router, useValue: {navigate}},
          {provide: FeedbackService, useValue: {confirm}},
        ],
      });
      const fixture = TestBed.createComponent(ToolbarComponent);
      fixture.detectChanges();
      const button = fixture.nativeElement.querySelector('button.sidebar-logout');
      expect(button.textContent).toContain('Logout');
      button.click();
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(clear).not.toHaveBeenCalled();
      await fixture.whenStable();
      if (confirmed) {
        expect(clear).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledOnceWith(['/auth/sign-in']);
      } else {
        expect(clear).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
      }
    });
  }
});
