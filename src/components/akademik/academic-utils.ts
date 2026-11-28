import type {
  AstraClass,
  AstraEnrollment,
  AstraEnrollmentStatus,
} from "~/lib/astra/academic-types";
import type { AstraErrorDetails } from "~/lib/astra/client";
import {
  astraReasonCode,
  isLockedPeriodConflict,
} from "~/lib/astra/operations-messages";

export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 500;
export const PAGE_SIZE = 50;
export const ABSENCE_NUMBER_REGEX = /^[1-9][0-9]*$/;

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

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

export interface AcademicMutationError {
  message: string;
  data?: {
    astraDetails?: AstraErrorDetails;
  } | null;
}

export interface ReasonDialogRequest {
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "default" | "destructive";
  onConfirm: (reason: string) => Promise<void>;
}

export function formatDateId(value: string | null | undefined): string {
  if (!value) return "-";
  const match = DATE_PATTERN.exec(value);
  if (!match) return value;
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTHS[monthIndex];
  if (!year || !monthName || !Number.isFinite(day)) return value;
  return `${day} ${monthName} ${year}`;
}

export function formatDateRangeId(startDate: string, endDate: string): string {
  return `${formatDateId(startDate)} – ${formatDateId(endDate)}`;
}

export function enrollmentStatusLabel(status: AstraEnrollmentStatus): string {
  switch (status) {
    case "active":
      return "Aktif";
    case "transferred":
      return "Pindah Kelas";
    case "promoted":
      return "Naik Kelas";
    case "graduated":
      return "Lulus";
    case "archived":
      return "Keluar";
  }
}

export function buildStudentRef(row: {
  student_id?: string | null;
  user_id: string | null;
}): { studentId?: string; userId?: string } | null {
  if (row.student_id && row.user_id) {
    return { studentId: row.student_id, userId: row.user_id };
  }
  if (row.student_id) {
    return { studentId: row.student_id };
  }
  if (row.user_id) {
    return { userId: row.user_id };
  }
  return null;
}

export function getErrorReasonCode(
  error: AcademicMutationError,
): string | null {
  return astraReasonCode(error.data?.astraDetails);
}

export function isLockedPeriodError(error: AcademicMutationError): boolean {
  return isLockedPeriodConflict(error.data?.astraDetails);
}

export function sortClassesByGradeAndName(
  classes: readonly AstraClass[],
): AstraClass[] {
  return [...classes].sort((a, b) => {
    const gradeA = a.grade ?? Number.MAX_SAFE_INTEGER;
    const gradeB = b.grade ?? Number.MAX_SAFE_INTEGER;
    if (gradeA !== gradeB) return gradeA - gradeB;
    return a.name.localeCompare(b.name, "id");
  });
}

export function studentRowKey(row: AstraEnrollment): string {
  return row.student_id ?? row.user_id ?? row.id;
}
