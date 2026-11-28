import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
const bunModule = "bun:test";
const { mock } = (await import(bunModule)) as {
  mock: { module(id: string, factory: () => unknown): void };
};
process.env.ASTRA_API_URL = "http://127.0.0.1:23590";
process.env.LOGTO_ENDPOINT = "http://127.0.0.1:23591";
process.env.LOGTO_BASE_URL = "http://localhost:3059";
process.env.LOGTO_POST_LOGOUT_REDIRECT_URI = "http://localhost:3059/login";

let currentRole = "school_admin";
mock.module("@logto/next/server-actions", () => ({
  getLogtoContext: async () => ({
    isAuthenticated: true,
    claims: { sub: "actor-1", roles: [currentRole] },
  }),
  getAccessTokenRSC: async () => "fixture-token",
}));

const { academicRouter } =
  await import("../src/server/api/routers/academic.ts");
const { calendarRouter } =
  await import("../src/server/api/routers/calendar.ts");
const { auditLogsRouter } =
  await import("../src/server/api/routers/audit-logs.ts");

const context = { headers: new Headers(), requestId: "tier1-test" };
const academic = academicRouter.createCaller(context);
const calendar = calendarRouter.createCaller(context);
const audit = auditLogsRouter.createCaller(context);

type Call = {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
};
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  currentRole = "school_admin";
});

function headers() {
  return {
    "Content-Type": "application/json",
    "X-Astra-Contract-Version": "v1",
  };
}

function astra(
  reply: (call: Call) => { status?: number; body: Record<string, unknown> },
) {
  const calls: Call[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const call: Call = {
      method: init?.method ?? "GET",
      path: url.pathname,
      search: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const { status = 200, body } = reply(call);
    return new Response(
      JSON.stringify({ meta: { request_id: "tier1-test" }, ...body }),
      { status, headers: headers() },
    );
  };
  return calls;
}

const ok = (data: unknown, meta?: Record<string, unknown>) => ({
  body: {
    success: true,
    data,
    ...(meta ? { meta: { request_id: "tier1-test", ...meta } } : {}),
  },
});
const conflict = (details: Record<string, unknown>) => ({
  status: 409,
  body: {
    success: false,
    error: { code: "CONFLICT", message: "Conflict", details },
  },
});

describe("Tier 1 tRPC role guards match Astra admin access", () => {
  it("lets staff read lists but not mutate or read audit logs", async () => {
    for (const role of ["teacher", "staff", "guru", "wali_kelas"]) {
      currentRole = role;
      const calls = astra(() => ok([]));
      assert.deepEqual(await academic.listPeriods(), []);
      assert.deepEqual(await calendar.list(), []);
      await assert.rejects(
        academic.createPeriod({
          name: "2026/2027 Genap",
          startDate: "2027-01-04",
          endDate: "2027-06-30",
        }),
        { code: "FORBIDDEN" },
      );
      await assert.rejects(
        calendar.createSingle({ date: "2026-08-17", reason: "Libur" }),
        { code: "FORBIDDEN" },
      );
      await assert.rejects(audit.list({}), { code: "FORBIDDEN" });
      assert.equal(calls.length, 2, role);
    }
  });

  it("admits school_admin and platform_admin to every Tier 1 surface", async () => {
    for (const role of ["school_admin", "platform_admin"]) {
      currentRole = role;
      const calls = astra((call) =>
        call.path.endsWith("/audit-logs")
          ? ok([], { pagination: { limit: 50, offset: 0, has_more: false } })
          : ok({ id: "p1" }),
      );
      await academic.lockPeriod({ id: "p1", reason: "Semester selesai" });
      await calendar.createSingle({ date: "2026-08-17", reason: "Libur" });
      await audit.list({});
      assert.equal(calls.length, 3, role);
    }
  });
});

describe("academic router Astra contract", () => {
  it("creates periods as drafts and forwards lock reasons", async () => {
    const calls = astra(() => ok({ id: "p1" }));
    await academic.createPeriod({
      name: "2026/2027 Genap",
      startDate: "2027-01-04",
      endDate: "2027-06-30",
    });
    await academic.lockPeriod({ id: "p1", reason: "Semester selesai" });
    assert.equal(calls[0]!.path, "/v1/admin/academic-periods");
    assert.deepEqual(calls[0]!.body, {
      name: "2026/2027 Genap",
      start_date: "2027-01-04",
      end_date: "2027-06-30",
      is_active: false,
    });
    assert.equal(calls[1]!.path, "/v1/admin/academic-periods/p1/lock");
    assert.deepEqual(calls[1]!.body, { reason: "Semester selesai" });
  });

  it("maps structured conflicts to clean Indonesian errors that keep Astra details", async () => {
    astra(() => conflict({ reason_code: "PERIOD_NOT_READY_FOR_ACTIVATION" }));
    await assert.rejects(
      academic.setActivePeriod({ id: "p2" }),
      (error: unknown) => {
        const caught = error as {
          code: string;
          message: string;
          cause?: { details?: unknown };
        };
        assert.equal(caught.code, "CONFLICT");
        assert.match(caught.message, /belum siap diaktifkan/);
        assert.deepEqual(caught.cause?.details, {
          reason_code: "PERIOD_NOT_READY_FOR_ACTIVATION",
        });
        return true;
      },
    );
  });

  it("requires a reason before sending a locked-period override", async () => {
    const calls = astra(() => ok({ id: "e1" }));
    await assert.rejects(
      academic.transferStudent({
        student: { studentId: "s1" },
        toClassId: "c2",
        academicPeriodId: "p1",
        overrideLocked: true,
      }),
      { code: "BAD_REQUEST" },
    );
    assert.equal(calls.length, 0);
    await academic.transferStudent({
      student: { studentId: "s1" },
      toClassId: "c2",
      academicPeriodId: "p1",
      overrideLocked: true,
      reason: "Koreksi data kelas",
    });
    assert.deepEqual(calls[0]!.body, {
      student_id: "s1",
      to_class_id: "c2",
      academic_period_id: "p1",
      override_locked: true,
      reason: "Koreksi data kelas",
    });
  });

  it("rejects an enrollment without a student reference", async () => {
    const calls = astra(() => ok({}));
    await assert.rejects(
      academic.enrollStudent({
        student: {},
        classId: "c1",
        academicPeriodId: "p1",
      }),
    );
    assert.equal(calls.length, 0);
  });

  it("previews and commits a batch transition with the verified hash", async () => {
    const calls = astra(() => ok({ source_hash: "abc", summary: {} }));
    const input = {
      fromAcademicPeriodId: "p-old",
      toAcademicPeriodId: "p-new",
      mode: "promote_to_next_year" as const,
      overrides: [
        { studentId: "s1", action: "retain" as const, toClassId: "c10" },
        {
          studentId: "s2",
          action: "exit" as const,
          exitStatus: "archived" as const,
        },
      ],
      clearConflictingAbsenceNumbers: true,
    };
    await academic.previewBatchTransition(input);
    await academic.commitBatchTransition({ ...input, sourceHash: "abc" });
    assert.equal(
      calls[0]!.path,
      "/v1/admin/enrollments/batch-transition/preview",
    );
    assert.equal(
      calls[1]!.path,
      "/v1/admin/enrollments/batch-transition/commit",
    );
    const commit = calls[1]!.body as Record<string, unknown>;
    assert.equal(commit.source_hash, "abc");
    assert.equal(commit.mode, "promote_to_next_year");
    assert.equal(commit.clear_conflicting_absence_numbers, true);
    assert.deepEqual((commit.overrides as unknown[])[0], {
      student_id: "s1",
      action: "retain",
      to_class_id: "c10",
    });
    assert.equal("source_hash" in (calls[0]!.body as object), false);
  });
});

describe("calendar router Astra contract", () => {
  it("sends one range request and surfaces conflict details", async () => {
    const calls = astra(() =>
      conflict({
        reason_code: "CALENDAR_CONFLICT",
        conflicting_dates: ["2026-08-17"],
        attendance_count: 12,
        approved_leave_count: 2,
      }),
    );
    await assert.rejects(
      calendar.createRange({
        startDate: "2026-08-17",
        endDate: "2026-08-19",
        reason: "Libur Kemerdekaan",
      }),
      (error: unknown) => {
        const caught = error as {
          code: string;
          message: string;
          cause?: { details?: Record<string, unknown> };
        };
        assert.equal(caught.code, "CONFLICT");
        assert.match(caught.message, /absensi atau izin/);
        assert.equal(caught.cause?.details?.attendance_count, 12);
        return true;
      },
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.path, "/v1/admin/calendar-exceptions/range");
    assert.deepEqual(calls[0]!.body, {
      academic_period_id: null,
      start_date: "2026-08-17",
      end_date: "2026-08-19",
      reason: "Libur Kemerdekaan",
      is_holiday: true,
    });
  });

  it("retries with an audited override reason", async () => {
    const calls = astra(() => ok({ group_id: "g1", items: [] }));
    await calendar.createRange({
      startDate: "2026-08-17",
      endDate: "2026-08-17",
      reason: "Libur",
      overrideConflicts: true,
      overrideReason: "Sekolah diliburkan mendadak",
    });
    assert.deepEqual(calls[0]!.body, {
      academic_period_id: null,
      start_date: "2026-08-17",
      end_date: "2026-08-17",
      reason: "Libur",
      is_holiday: true,
      override_conflicts: true,
      override_reason: "Sekolah diliburkan mendadak",
    });
  });

  it("rejects invalid ranges before contacting Astra", async () => {
    const calls = astra(() => ok({}));
    await assert.rejects(
      calendar.createRange({
        startDate: "2026-08-19",
        endDate: "2026-08-17",
        reason: "Libur",
      }),
    );
    await assert.rejects(
      calendar.createRange({
        startDate: "2026-01-01",
        endDate: "2026-04-01",
        reason: "Libur",
      }),
    );
    await assert.rejects(
      calendar.createRange({
        startDate: "2026-08-17",
        endDate: "2026-08-17",
        reason: "Libur",
        overrideConflicts: true,
      }),
    );
    assert.equal(calls.length, 0);
    await calendar.createRange({
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      reason: "Libur Panjang",
    });
    assert.equal(calls.length, 1);
  });

  it("deletes a holiday group by its group id", async () => {
    const calls = astra(() => ok({}));
    await calendar.deleteGroup({ groupId: "g/1" });
    assert.equal(calls[0]!.method, "DELETE");
    assert.equal(calls[0]!.path, "/v1/admin/calendar-exceptions/group/g%2F1");
  });
});

describe("audit log router Astra contract", () => {
  it("forwards server-side filters and pagination and maps the rows", async () => {
    const calls = astra(() =>
      ok(
        [
          {
            id: "a1",
            actor_id: "u1",
            actor_name: "Admin",
            action: "lock_academic_period",
            entity_type: "academic_period",
            entity_id: "p1",
            details: { reason: "Semester selesai", email: "a***@x.id" },
            request_id: "req-1",
            trace_id: null,
            created_at: "2026-11-27T01:00:00.000Z",
          },
        ],
        { pagination: { limit: 25, offset: 50, has_more: true } },
      ),
    );
    const page = await audit.list({
      limit: 25,
      offset: 50,
      entityType: "academic_period",
      action: "lock_academic_period",
      actorId: "u1",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });
    assert.equal(calls[0]!.path, "/v1/admin/audit-logs");
    assert.deepEqual(Object.fromEntries(calls[0]!.search), {
      limit: "25",
      offset: "50",
      entity_type: "academic_period",
      action: "lock_academic_period",
      actor_id: "u1",
      start_date: "2026-11-01",
      end_date: "2026-11-30",
    });
    assert.equal(page.hasMore, true);
    assert.equal(page.items[0]!.requestId, "req-1");
    assert.equal(page.items[0]!.traceId, null);
    assert.equal(page.items[0]!.actorName, "Admin");
  });

  it("rejects reversed dates and oversized pages before contacting Astra", async () => {
    const calls = astra(() => ok([]));
    await assert.rejects(
      audit.list({ startDate: "2026-12-01", endDate: "2026-11-01" }),
    );
    await assert.rejects(audit.list({ limit: 101 }));
    assert.equal(calls.length, 0);
  });
});
