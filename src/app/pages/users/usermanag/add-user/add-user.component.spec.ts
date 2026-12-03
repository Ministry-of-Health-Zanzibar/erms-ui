import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { CouncilService } from '../../../../services/system-configuration/council.service';
import { LocationService } from '../../../../services/system-configuration/location.service';
import { RolePermissionService } from '../../../../services/users/role-permission.service';
import { UserService } from '../../../../services/users/user.service';

import { AddUserComponent } from './add-user.component';

describe('AddUserComponent', () => {
  let component: AddUserComponent;
  let fixture: ComponentFixture<AddUserComponent>;
  let addUser: jasmine.Spy;
  let fire: jasmine.Spy;
  let close: jasmine.Spy;

  beforeEach(async () => {
    addUser = jasmine.createSpy('addUser');
    fire = jasmine.createSpy('fire').and.resolveTo({ isConfirmed: true });
    close = jasmine.createSpy('close');
    await TestBed.configureTestingModule({
      imports: [AddUserComponent],
      providers: [
        provideNativeDateAdapter(),
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: null },
        { provide: MatDialogRef, useValue: { close } },
        { provide: FeedbackService, useValue: { fire } },
        { provide: UserService, useValue: { addUser } },
        { provide: RolePermissionService, useValue: { getAllRoles: () => of({ data: [] }) } },
        { provide: LocationService, useValue: {} },
        { provide: CouncilService, useValue: {} },
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(AddUserComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('accepts the eighteenth birthday and blocks a birth date one day later', () => {
    const birthDate = component.userForm.get('date_of_birth')!;
    const limit = component.latestRegistrationBirthDate;
    const oneDayLater = new Date(limit.getFullYear(), limit.getMonth(), limit.getDate() + 1);

    birthDate.setValue(oneDayLater);
    expect(birthDate.hasError('matDatepickerMax')).toBeTrue();
    birthDate.setValue(limit);
    expect(birthDate.valid).toBeTrue();
  });

  it('shows the email delivery warning and preserves the generated temporary password', async () => {
    addUser.and.returnValue(of({
      message: 'The account was created. Email delivery failed.',
      credentials_emailed: false,
      email: 'register@example.com',
      password: 'Test<Pass>&1',
      statusCode: 201,
    }));
    component.userForm.patchValue({
      first_name: 'Test', middle_name: 'Example', last_name: 'User', address: 'Zanzibar',
      phone_no: '0777000001', email: 'register@example.com', gender: 'Male',
      date_of_birth: new Date(1990, 0, 1), role_id: 1,
    });

    component.saveUser();

    expect(addUser).toHaveBeenCalledWith(jasmine.objectContaining({ date_of_birth: '1990-01-01' }));
    expect(fire).toHaveBeenCalledWith(jasmine.objectContaining({
      title: 'User created',
      text: 'The account was created. Email delivery failed.',
      icon: 'warning',
      html: jasmine.stringContaining('Test&lt;Pass&gt;&amp;1'),
    }));
    await fixture.whenStable();
    expect(close).toHaveBeenCalledWith(true);
  });
});
