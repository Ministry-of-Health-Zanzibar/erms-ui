import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, filter, map, Observable } from 'rxjs';
import { FeedbackService } from '@shared/services/feedback.service';
import { TelemedicineRoutingDialogComponent } from './telemedicine-routing-dialog.component';

type Origin = 'patient_history_workflow' | 'hospital_follow_up';

interface History {
  patient_histories_id: number;
  patient_id?: number;
  patient?: { patient_id?: number; name?: string };
}

interface RequestDetails {
  telemedicine_reason?: string;
  birth_file?: File;
  passport_file?: File;
  hospital_report_text?: string;
  next_appointment_date?: string;
  hospital_report_file?: File;
}

@Injectable({ providedIn: 'root' })
export class HistoryTelemedicineRequest {
  private readonly dialog = inject(MatDialog);
  private readonly feedback = inject(FeedbackService);

  open(history: History, mode: Origin = 'patient_history_workflow'): Observable<FormData> {
    const historyId = Number(history.patient_histories_id);
    const patientId = Number(history.patient_id || history.patient?.patient_id);
    if (!historyId || !patientId) {
      this.feedback.error('Telemedicine request failed', 'The patient history is missing a valid patient reference.');
      return EMPTY;
    }

    return this.dialog.open<TelemedicineRoutingDialogComponent, unknown, RequestDetails>(
      TelemedicineRoutingDialogComponent, {
        width: '520px',
        maxWidth: 'calc(100vw - 32px)',
        disableClose: true,
        data: { patientName: history.patient?.name, mode },
      },
    ).afterClosed().pipe(
      filter((data): data is RequestDetails => !!data),
      map(data => {
        const payload = new FormData();
        payload.append('origin', mode);
        payload.append('request_type', 'follow_up');
        payload.append('patient_id', String(patientId));
        payload.append('patient_histories_id', String(historyId));
        if (data.telemedicine_reason) payload.append('reason', data.telemedicine_reason);
        if (data.birth_file) payload.append('birth_file', data.birth_file);
        if (data.passport_file) payload.append('passport_file', data.passport_file);
        if (data.hospital_report_text) payload.append('hospital_report_text', data.hospital_report_text);
        if (data.next_appointment_date) payload.append('next_appointment_date', data.next_appointment_date);
        if (data.hospital_report_file) payload.append('hospital_report_file', data.hospital_report_file);
        return payload;
      }),
    );
  }
}
