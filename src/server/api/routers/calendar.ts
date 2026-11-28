import { z } from "zod";
import { astraRequest } from "~/lib/astra/client";
import { fetchCompleteList } from "~/lib/astra/complete-list";
import type {
  AstraCalendarException,
  AstraCalendarRange,
} from "~/lib/astra/academic-types";
import { withOperationErrors } from "~/server/api/routers/astra-operation-error";
import {
  adminProcedure,
  createTRPCRouter,
  privilegedProcedure,
} from "~/server/api/trpc";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const idSchema = z.string().trim().min(1).max(128);
const holidayReason = z.string().trim().min(1).max(255);
const overrideReason = z.string().trim().min(3).max(500);

const conflictOverride = {
  overrideConflicts: z.boolean().optional(),
  overrideReason: overrideReason.optional(),
};

function conflictBody(input: {
  overrideConflicts?: boolean;
  overrideReason?: string;
}) {
  return input.overrideConflicts
    ? { override_conflicts: true, override_reason: input.overrideReason }
    : {};
}

const conflictRefinement = (input: {
  overrideConflicts?: boolean;
  overrideReason?: string;
}) => !input.overrideConflicts || Boolean(input.overrideReason);

const conflictRefinementMessage = {
  message: "Alasan wajib diisi untuk melanjutkan meski ada data absensi.",
  path: ["overrideReason"],
};

const MAX_RANGE_DAYS = 90;

export function inclusiveDaySpan(start: string, end: string): number {
  return (
    Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86_400_000,
    ) + 1
  );
}

export const calendarRouter = createTRPCRouter({
  list: privilegedProcedure
    .input(
      z
        .object({
          academicPeriodId: idSchema.optional(),
          startDate: dateSchema.optional(),
          endDate: dateSchema.optional(),
        })
        .optional(),
    )
    .query(({ input }) => {
      const search = new URLSearchParams();
      if (input?.academicPeriodId) {
        search.set("academic_period_id", input.academicPeriodId);
      }
      if (input?.startDate) search.set("start_date", input.startDate);
      if (input?.endDate) search.set("end_date", input.endDate);
      const encoded = search.toString();
      return withOperationErrors(() =>
        fetchCompleteList<AstraCalendarException>(
          `/v1/admin/calendar-exceptions${encoded ? `?${encoded}` : ""}`,
        ),
      );
    }),

  createSingle: adminProcedure
    .input(
      z
        .object({
          academicPeriodId: idSchema.nullable().optional(),
          date: dateSchema,
          reason: holidayReason,
          isHoliday: z.boolean().optional(),
          ...conflictOverride,
        })
        .refine(conflictRefinement, conflictRefinementMessage),
    )
    .mutation(({ input }) =>
      withOperationErrors(() =>
        astraRequest<AstraCalendarException>("/v1/admin/calendar-exceptions", {
          method: "POST",
          body: JSON.stringify({
            academic_period_id: input.academicPeriodId ?? null,
            date: input.date,
            reason: input.reason,
            is_holiday: input.isHoliday ?? true,
            ...conflictBody(input),
          }),
        }),
      ),
    ),

  createRange: adminProcedure
    .input(
      z
        .object({
          academicPeriodId: idSchema.nullable().optional(),
          startDate: dateSchema,
          endDate: dateSchema,
          reason: holidayReason,
          isHoliday: z.boolean().optional(),
          ...conflictOverride,
        })
        .refine((input) => input.startDate <= input.endDate, {
          message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
          path: ["endDate"],
        })
        .refine(
          (input) =>
            inclusiveDaySpan(input.startDate, input.endDate) <= MAX_RANGE_DAYS,
          {
            message: `Rentang libur maksimal ${MAX_RANGE_DAYS} hari.`,
            path: ["endDate"],
          },
        )
        .refine(conflictRefinement, conflictRefinementMessage),
    )
    .mutation(({ input }) =>
      withOperationErrors(() =>
        astraRequest<AstraCalendarRange>(
          "/v1/admin/calendar-exceptions/range",
          {
            method: "POST",
            body: JSON.stringify({
              academic_period_id: input.academicPeriodId ?? null,
              start_date: input.startDate,
              end_date: input.endDate,
              reason: input.reason,
              is_holiday: input.isHoliday ?? true,
              ...conflictBody(input),
            }),
          },
        ),
      ),
    ),

  update: adminProcedure
    .input(
      z.object({
        id: idSchema,
        date: dateSchema.optional(),
        reason: holidayReason.optional(),
        isHoliday: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) =>
      withOperationErrors(() =>
        astraRequest<AstraCalendarException>(
          `/v1/admin/calendar-exceptions/${encodeURIComponent(input.id)}`,
          {
            method: "PUT",
            body: JSON.stringify({
              date: input.date,
              reason: input.reason,
              is_holiday: input.isHoliday,
            }),
          },
        ),
      ),
    ),

  delete: adminProcedure
    .input(z.object({ id: idSchema }))
    .mutation(({ input }) =>
      withOperationErrors(() =>
        astraRequest<{ id: string }>(
          `/v1/admin/calendar-exceptions/${encodeURIComponent(input.id)}`,
          { method: "DELETE" },
        ),
      ),
    ),

  deleteGroup: adminProcedure
    .input(z.object({ groupId: idSchema }))
    .mutation(({ input }) =>
      withOperationErrors(() =>
        astraRequest<unknown>(
          `/v1/admin/calendar-exceptions/group/${encodeURIComponent(input.groupId)}`,
          { method: "DELETE" },
        ),
      ),
    ),
});

export type CalendarRouter = typeof calendarRouter;
