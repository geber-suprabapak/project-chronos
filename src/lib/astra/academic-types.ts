export interface AstraAcademicPeriod {
  id: string;
  school_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_locked?: boolean | null;
  locked_at?: string | null;
  locked_by?: string | null;
  lock_reason?: string | null;
}

export interface AstraClass {
  id: string;
  school_id: string;
  academic_period_id?: string | null;
  name: string;
  grade?: number | null;
}

export type AstraEnrollmentStatus =
  "active" | "transferred" | "promoted" | "graduated" | "archived";

export interface AstraEnrollment {
  id: string;
  user_id: string | null;
  student_id?: string | null;
  class_id: string;
  academic_period_id: string;
  status: AstraEnrollmentStatus;
  class_name?: string | null;
  student_name?: string | null;
  nis?: string | null;
  period_name?: string | null;
  absence_number?: string | null;
  effective_start_date?: string | null;
  effective_end_date?: string | null;
}

export interface AstraCalendarException {
  id: string;
  school_id?: string | null;
  academic_period_id?: string | null;
  group_id?: string | null;
  date: string;
  reason: string;
  is_holiday: boolean;
}

export interface AstraCalendarRange {
  group_id: string;
  items: AstraCalendarException[];
}

export type AuditLogDetailValue =
  | string
  | number
  | boolean
  | null
  | readonly AuditLogDetailValue[]
  | { readonly [key: string]: AuditLogDetailValue | undefined };

export interface AstraAuditLog {
  id: string;
  actor_id?: string | null;
  actor_name?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details?: { readonly [key: string]: AuditLogDetailValue | undefined } | null;
  request_id?: string | null;
  trace_id?: string | null;
  created_at: string;
}

export type BatchTransitionMode = "promote_to_next_year" | "continue_semester";

export interface BatchTransitionSummary {
  total: number;
  promoted: number;
  continued: number;
  retained: number;
  transferred: number;
  graduated: number;
  exited: number;
  conflicts: number;
  cleared_absence_numbers: number;
}

export interface BatchTransitionClassMapping {
  from_class_id: string;
  from_class_name: string;
  from_grade: number | null;
  to_class_id: string | null;
  to_class_name: string | null;
  action: "promote" | "continue" | "graduate";
  student_count: number;
}

export interface BatchTransitionItem {
  student_id: string;
  user_id: string | null;
  nis: string | null;
  full_name: string | null;
  from_class_id: string;
  from_class_name: string;
  to_class_id: string | null;
  to_class_name: string | null;
  action: "promote" | "continue" | "retain" | "transfer" | "graduate" | "exit";
  resolved_absence_number: string | null;
  absence_number_cleared: boolean;
  conflict: { type: string; message: string } | null;
}

export interface BatchTransitionPreview {
  source_hash: string;
  from_period: AstraAcademicPeriod;
  to_period: AstraAcademicPeriod;
  requires_lock_override: boolean;
  summary: BatchTransitionSummary;
  class_mappings: BatchTransitionClassMapping[];
  unmapped_classes: {
    class_id: string;
    name: string;
    grade: number | null;
    student_count: number;
  }[];
  items: BatchTransitionItem[];
  conflicts: {
    student_id: string;
    nis: string | null;
    full_name: string | null;
    type: string;
    message: string;
  }[];
}
