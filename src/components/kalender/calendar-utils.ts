import { z } from "zod";
import type { AstraErrorDetails } from "~/lib/astra/client";

export const MAX_RANGE_DAYS = 90;
export const MIN_OVERRIDE_REASON = 3;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface HolidayRow {
  id: string;
  academic_period_id?: string | null;
  group_id?: string | null;
  date: string;
  reason: string;
  is_holiday: boolean;
}

export interface HolidayEntry {
  key: string;
  groupId: string | null;
  startDate: string;
  endDate: string;
  reason: string;
  periodId: string | null;
  rows: readonly HolidayRow[];
}

export type HolidayDraft =
  | {
      mode: "single";
      periodId: string | null;
      date: string;
      reason: string;
    }
  | {
      mode: "range";
      periodId: string | null;
      startDate: string;
      endDate: string;
      reason: string;
    };

export interface CalendarConflict {
  attendanceCount: number;
  approvedLeaveCount: number;
  dates: readonly string[];
}

function parts(
  date: string,
): { year: string; month: number; day: number } | null {
  const match = DATE_PATTERN.exec(date);
  if (!match) return null;
  return {
    year: match[1] ?? "",
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function formatDate(date: string): string {
  const p = parts(date);
  const month = p ? MONTHS[p.month - 1] : undefined;
  if (!p || !month) return date;
  return `${p.day} ${month} ${p.year}`;
}

export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  const s = parts(start);
  const e = parts(end);
  const sMonth = s ? MONTHS[s.month - 1] : undefined;
  const eMonth = e ? MONTHS[e.month - 1] : undefined;
  if (!s || !e || !sMonth || !eMonth) {
    return `${formatDate(start)} – ${formatDate(end)}`;
  }
  if (s.year === e.year && s.month === e.month) {
    return `${s.day}–${e.day} ${eMonth} ${e.year}`;
  }
  if (s.year === e.year) {
    return `${s.day} ${sMonth} – ${e.day} ${eMonth} ${e.year}`;
  }
  return `${formatDate(start)} – ${formatDate(end)}`;
}

export function inclusiveDays(start: string, end: string): number {
  return (
    Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86_400_000,
    ) + 1
  );
}

export function groupHolidays(rows: readonly HolidayRow[]): HolidayEntry[] {
  const groups = new Map<string, HolidayRow[]>();
  const entries: HolidayEntry[] = [];
  for (const row of rows) {
    if (row.group_id) {
      const bucket = groups.get(row.group_id);
      if (bucket) bucket.push(row);
      else groups.set(row.group_id, [row]);
    } else {
      entries.push({
        key: row.id,
        groupId: null,
        startDate: row.date,
        endDate: row.date,
        reason: row.reason,
        periodId: row.academic_period_id ?? null,
        rows: [row],
      });
    }
  }
  for (const [groupId, bucket] of groups) {
    const sorted = [...bucket].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    if (!first || !last) continue;
    entries.push({
      key: `group:${groupId}`,
      groupId,
      startDate: first.date,
      endDate: last.date,
      reason: first.reason,
      periodId: first.academic_period_id ?? null,
      rows: sorted,
    });
  }
  return entries.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function validateDraft(draft: HolidayDraft): string | null {
  if (draft.reason.trim().length === 0) return "Keterangan wajib diisi.";
  if (draft.reason.trim().length > 255) {
    return "Keterangan maksimal 255 karakter.";
  }
  if (draft.mode === "single") {
    return DATE_PATTERN.test(draft.date) ? null : "Tanggal wajib diisi.";
  }
  if (!DATE_PATTERN.test(draft.startDate)) return "Tanggal mulai wajib diisi.";
  if (!DATE_PATTERN.test(draft.endDate)) return "Tanggal selesai wajib diisi.";
  if (draft.endDate < draft.startDate) {
    return "Tanggal selesai tidak boleh sebelum tanggal mulai.";
  }
  if (inclusiveDays(draft.startDate, draft.endDate) > MAX_RANGE_DAYS) {
    return `Rentang libur maksimal ${MAX_RANGE_DAYS} hari.`;
  }
  return null;
}

const calendarConflictSchema = z.object({
  attendance_count: z.number().finite().optional(),
  approved_leave_count: z.number().finite().optional(),
  conflicting_dates: z.array(z.string()).optional(),
});

export function parseCalendarConflict(
  details: AstraErrorDetails,
): CalendarConflict {
  const parsed = calendarConflictSchema.safeParse(details);
  if (!parsed.success) {
    return { attendanceCount: 0, approvedLeaveCount: 0, dates: [] };
  }
  return {
    attendanceCount: parsed.data.attendance_count ?? 0,
    approvedLeaveCount: parsed.data.approved_leave_count ?? 0,
    dates: parsed.data.conflicting_dates ?? [],
  };
}

export function describeConflict(conflict: CalendarConflict): string {
  const counts = `Sudah ada ${conflict.attendanceCount} data absensi dan ${conflict.approvedLeaveCount} izin disetujui`;
  if (conflict.dates.length === 0) return `${counts} pada rentang tanggal ini.`;
  const shown = conflict.dates.slice(0, 10).map(formatDate).join(", ");
  const rest = conflict.dates.length - 10;
  const suffix = rest > 0 ? `, dan ${rest} tanggal lainnya` : "";
  return `${counts} pada tanggal ${shown}${suffix}.`;
}
