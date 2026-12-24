import { Component, Input } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';

@Component({
  selector: 'app-case-document-input',
  standalone: true,
  template: `
    <label [class.custom-picker]="customPicker">
      @if (!customPicker) {
        <strong>{{ label }}{{ required ? ' (required)' : '' }}</strong>
        <small>PDF, JPG or PNG · up to 2 MB</small>
      }
      <ng-content />
      <input #picker type="file" accept=".pdf,.jpg,.jpeg,.png" [required]="required" (change)="select(picker)" />
    </label>
    @if (control.value) {
      <button type="button" (click)="picker.value = ''; select(picker)">{{ replacing ? 'Cancel selection' : 'Remove ' + label.toLowerCase() }}</button>
    }
    @if (control.hasError('document')) {
      <p role="alert">Choose a PDF, JPG or PNG file up to 2 MB.</p>
    } @else if (control.touched && control.hasError('required')) {
      <p role="alert">Attach the {{ label.toLowerCase() }}.</p>
    }
  `,
  styles: [`
    :host { display: block; margin-block: .75rem; padding: .8rem; border: 1px dashed var(--rms-border);
      border-radius: var(--rms-control-radius); font-size: .8125rem; }
    label { display: grid; gap: .3rem; }
    label.custom-picker { position: relative; display: block; }
    .custom-picker input { position: absolute; width: 1px; height: 1px; opacity: 0; }
    .custom-picker:has(input:focus-visible) { outline: 2px solid #2563eb; border-radius: .75rem; }
    small { color: var(--rms-text-muted); }
    input { max-width: 100%; min-width: 0; }
    button { margin-top: .35rem; text-decoration: underline; }
    p { color: var(--mat-form-field-error-text-color, #b91c1c); }
  `],
})
export class CaseDocumentInputComponent {
  @Input() customPicker = false;
  @Input() replacing = false;
  @Input({required: true}) label!: string;
  @Input({required: true}) control!: FormControl<File | null>;

  get required(): boolean {
    return this.control.hasValidator(Validators.required);
  }

  select(input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    this.control.markAsTouched();
    this.control.setValue(file);
    if (file && (!/\.(pdf|jpe?g|png)$/i.test(file.name) || !file.size || file.size > 2 * 1024 * 1024)) {
      this.control.setErrors({document: true});
    }
  }
}
