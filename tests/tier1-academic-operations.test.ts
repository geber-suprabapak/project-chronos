import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveCalendarException,
  resolveHoliday,
} from "../src/server/attendance/calendar-holiday.ts";
import {
  astraReasonCode,
  describeOperationFailure,
  FALLBACK_OPERATION_MESSAGE,
  isCalendarConflict,
  isLockedPeriodConflict,
} from "../src/lib/astra/operations-messages.ts";
import {
  canAccessAuditLogs,
  canManageAcademicOperations,
  canManageCalendar,
  canOverrideLockedPeriod,
  APP_ROLES,
  type AppRole,
} from "../src/server/auth/rbac.ts";
import {
  actionLabel,
  entityTypeLabel,
  AUDIT_ACTION_OPTIONS,
  AUDIT_ENTITY_OPTIONS,
} from "../src/components/audit-log/action-labels.ts";

const PERIOD = "period-1";
const global = (date: string, isHoliday = true) => ({
  academic_period_id: null,
  date,
  is_holiday: isHoliday,
  reason: "Libur Nasional",
});
const scoped = (date: string, isHoliday: boolean) => ({
  academic_period_id: PERIOD,
  date,
  is_holiday: isHoliday,
  reason: "Jadwal Khusus",
});

describe("calendar holiday precedence", () => {
  it("treats a school-wide exception (no period) as a holiday", () => {
    assert.equal(
      resolveHoliday([global("2026-08-17")], PERIOD, "2026-08-17")?.reason,
      "Libur Nasional",
    );
  });

  it("ignores other dates and other periods", () => {
    const other = { ...scoped("2026-08-17", true), academic_period_id: "x" };
    assert.equal(resolveHoliday([other], PERIOD, "2026-08-17"), null);
    assert.equal(
      resolveHoliday([global("2026-08-18")], PERIOD, "2026-08-17"),
      null,
    );
  });

  it("lets a period-specific working day cancel a school-wide holiday", () => {
    const rows = [global("2026-08-17"), scoped("2026-08-17", false)];
    assert.equal(resolveHoliday(rows, PERIOD, "2026-08-17"), null);
    assert.equal(
      resolveCalendarException(rows, PERIOD, "2026-08-17")?.is_holiday,
      false,
    );
  });

  it("lets a period-specific holiday win over a school-wide working day", () => {
    const rows = [global("2026-08-17", false), scoped("2026-08-17", true)];
    assert.equal(
      resolveHoliday(rows, PERIOD, "2026-08-17")?.reason,
      "Jadwal Khusus",
    );
  });

  it("normalizes timestamp dates", () => {
    assert.notEqual(
      resolveHoliday(
        [{ ...global("2026-08-17T00:00:00.000Z") }],
        PERIOD,
        "2026-08-17",
      ),
      null,
    );
  });
});

describe("academic operation messages", () => {
  it("maps Astra reason codes to Indonesian operational copy", () => {
    const details = { reason_code: "STALE_PREVIEW" };
    assert.equal(astraReasonCode(details), "STALE_PREVIEW");
    const message = describeOperationFailure(409, details);
    assert.match(message, /pratinjau/i);
    assert.doesNotMatch(message, /source_hash|enrollment|Leave Period/i);
  });

  it("never leaks internal terms in any message", () => {
    for (const code of [
      "PERIOD_LOCKED",
      "PERIOD_ALREADY_LOCKED",
      "PERIOD_NOT_LOCKED",
      "PERIOD_NOT_READY_FOR_ACTIVATION",
      "CANNOT_DEACTIVATE_ACTIVE_PERIOD",
      "CLASS_IN_USE",
      "ABSENCE_NUMBER_CONFLICT",
      "STALE_PREVIEW",
      "BATCH_TRANSITION_CONFLICT",
      "CALENDAR_CONFLICT",
      "CALENDAR_DUPLICATE_DATE",
    ]) {
      const message = describeOperationFailure(409, { reason_code: code });
      assert.notEqual(message, describeOperationFailure(409, {}), code);
      assert.doesNotMatch(
        message,
        /source_hash|enrollment|Leave Period|override|commit|preview|batch/i,
        code,
      );
    }
  });

  it("falls back by status, then to a generic message", () => {
    assert.match(describeOperationFailure(403, undefined), /izin/);
    assert.equal(
      describeOperationFailure(500, "unexpected"),
      FALLBACK_OPERATION_MESSAGE,
    );
    assert.equal(astraReasonCode(null), null);
    assert.equal(astraReasonCode("string"), null);
  });

  it("detects the conflicts that open confirmation dialogs", () => {
    assert.equal(
      isLockedPeriodConflict({ reason_code: "PERIOD_LOCKED" }),
      true,
    );
    assert.equal(
      isLockedPeriodConflict({ reason_code: "CLASS_IN_USE" }),
      false,
    );
    assert.equal(
      isCalendarConflict({ reason_code: "CALENDAR_CONFLICT" }),
      true,
    );
    assert.equal(isCalendarConflict(undefined), false);
  });
});

describe("Tier 1 RBAC predicates mirror Astra assertAdminAccess", () => {
  const allowed: readonly AppRole[] = [
    "platform_admin",
    "school_admin",
    "admin",
    "kepala_sekolah",
  ];
  const predicates = [
    canManageAcademicOperations,
    canManageCalendar,
    canAccessAuditLogs,
    canOverrideLockedPeriod,
  ];

  it("admit exactly the admin roles and aliases", () => {
    for (const predicate of predicates) {
      for (const role of APP_ROLES) {
        assert.equal(
          predicate(role),
          allowed.includes(role),
          `${predicate.name}:${role}`,
        );
      }
      assert.equal(predicate(null), false);
      assert.equal(predicate(undefined), false);
    }
  });
});

describe("audit log Indonesian label helpers", () => {
  it("maps Tier 1 actions and entities without internal jargon", () => {
    assert.equal(actionLabel("lock_academic_period"), "Kunci Periode Akademik");
    assert.equal(
      actionLabel("batch_transition_enrollments"),
      "Kenaikan/Perpindahan Kelas Massal",
    );
    assert.equal(entityTypeLabel("class_enrollment"), "Penempatan Siswa");
    assert.equal(actionLabel("unknown_action_xyz"), null);
    assert.equal(entityTypeLabel("unknown_entity_xyz"), null);
    for (const option of [...AUDIT_ACTION_OPTIONS, ...AUDIT_ENTITY_OPTIONS]) {
      assert.doesNotMatch(
        option.label,
        /source_hash|Leave Period|enrollment/i,
        option.value,
      );
    }
  });
});
