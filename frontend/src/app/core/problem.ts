import { HttpErrorResponse } from '@angular/common/http';

const KNOWN = ['BAD_CODE', 'WRONG_LOGIN', 'TOO_MANY_ATTEMPTS', 'INVALID_INPUT', 'EMAIL_NOT_VERIFIED', 'CHANGED_ELSEWHERE', 'NOT_FOUND', 'SAME_PERSON', 'ALREADY_PARENT', 'PHOTO_TOO_LARGE', 'PHOTO_WRONG_TYPE', 'PHOTO_UNREADABLE', 'PHOTO_TOO_MANY_PIXELS', 'PHOTO_IN_FUTURE', 'PHOTO_BEFORE_BIRTH', 'EMPTY_TREE', 'NOT_REVIEWED_YET', 'WRONG_PASSWORD', 'NOT_ALLOWED', 'OWN_ACCOUNT', 'NOT_CONFIRMED'];

/** Turns any failure into a code that has a translated message. */
export function problemCode(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'UNEXPECTED';
  }
  if (error.status === 0 || error.status === 502 || error.status === 504) {
    return 'OFFLINE';
  }
  const code: unknown = error.error?.code;
  return typeof code === 'string' && KNOWN.includes(code) ? code : 'UNEXPECTED';
}
