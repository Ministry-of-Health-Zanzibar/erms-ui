import { HttpContext, HttpContextToken } from '@angular/common/http';

export const TABLE_DATA_REQUEST = new HttpContextToken<boolean>(() => false);

export function tableDataContext(): HttpContext {
  return new HttpContext().set(TABLE_DATA_REQUEST, true);
}
