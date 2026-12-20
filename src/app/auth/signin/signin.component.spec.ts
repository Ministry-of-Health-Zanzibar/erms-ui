import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { InactivityService } from '@core/accountants/inactivity.service';
import { FeedbackService } from '@shared/services/feedback.service';

import { SigninComponent } from './signin.component';

describe('SigninComponent', () => {
  let component: SigninComponent;
  let fixture: ComponentFixture<SigninComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SigninComponent],
      providers: [
        provideRouter([]), provideNoopAnimations(),
        {provide: AuthService, useValue: {}},
        {provide: InactivityService, useValue: {}},
        {provide: FeedbackService, useValue: {}},
      ],
    })
    .compileComponents();
    
    spyOn(Storage.prototype, 'clear');
    fixture = TestBed.createComponent(SigninComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the WhatsApp support link without the manual in either language', () => {
    for (const lang of ['en', 'sw'] as const) {
      component.lang = lang;
      fixture.detectChanges();
      const links = fixture.nativeElement.querySelectorAll('.signin-support a');
      expect(links.length).toBe(1);
      expect(links[0].href).toContain('chat.whatsapp.com');
    }
  });
});
