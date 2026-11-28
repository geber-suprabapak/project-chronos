import { normalizeDateOnly } from "../../lib/date-utils.ts";

export interface CalendarExceptionRow {
  academic_period_id?: string | null;
  date: string;
  is_holiday?: boolean | null;
  reason?: string | null;
  group_id?: string | null;
}

export function resolveCalendarException<T extends CalendarExceptionRow>(
  exceptions: readonly T[],
  periodId: string,
  date: string,
): T | null {
  const sameDate = exceptions.filter(
    (exception) => normalizeDateOnly(exception.date) === date,
  );
  return (
    sameDate.find((exception) => exception.academic_period_id === periodId) ??
    sameDate.find((exception) => !exception.academic_period_id) ??
    null
  );
}

export function resolveHoliday<T extends CalendarExceptionRow>(
  exceptions: readonly T[],
  periodId: string,
  date: string,
): T | null {
  const resolved = resolveCalendarException(exceptions, periodId, date);
  return resolved?.is_holiday === true ? resolved : null;
}
