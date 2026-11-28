import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { astraRequest } from "~/lib/astra/client";
import { fetchCompleteList } from "~/lib/astra/complete-list";
import type {
  AstraAcademicPeriod,
  AstraClass,
  AstraEnrollment,
  AuditLogDetailValue,
  BatchTransitionPreview,
} from "~/lib/astra/academic-types";
import { withOperationErrors } from "~/server/api/routers/astra-operation-error";
import {
  adminProcedure,
  createTRPCRouter,
  privilegedProcedure,
} from "~/server/api/trpc";
import { canOverrideLockedPeriod } from "~/server/auth/rbac";

const idSchema = z.string().trim().min(1).max(128);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const reasonSchema = z.string().trim().min(3).max(500);

const lockOverride = {
  overrideLocked: z.boolean().optional(),
  reason: reasonSchema.optional(),
};

function lockOverrideBody(
  role: Parameters<typeof canOverrideLockedPeriod>[0],
  input: { overrideLocked?: boolean; reason?: string },
) {
  if (!input.overrideLocked) return {};
  if (!canOverrideLockedPeriod(role)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  if (!input.reason) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Alasan perubahan wajib diisi untuk mengubah periode terkunci.",
    });
  }
  return { override_locked: true, reason: input.reason };
}

function post<T>(path: string, body: AuditLogDetailValue) {
  return astraRequest<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

const studentRef = z
  .object({
    studentId: idSchema.optional(),
    userId: idSchema.optional(),
  })
  .refine((value) => Boolean(value.studentId ?? value.userId), {
    message: "Siswa wajib dipilih.",
  });

const absenceNumber = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .nullable()
  .optional();

const batchInput = z.object({
  fromAcademicPeriodId: idSchema,
  toAcademicPeriodId: idSchema,
  mode: z.enum(["promote_to_next_year", "continue_semester"]),
  classMappings: z
    .array(
      z.object({
        fromClassId: idSchema,
        toClassId: idSchema.nullable(),
        action: z.enum(["promote", "continue", "graduate"]),
      }),
    )
    .max(200)
    .optional(),
  overrides: z
    .array(
      z.object({
        studentId: idSchema,
        action: z.enum(["retain", "transfer", "exit"]),
        toClassId: idSchema.nullable().optional(),
        exitStatus: z.enum(["graduated", "archived"]).optional(),
        absenceNumber: absenceNumber,
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .max(2000)
    .optional(),
  clearConflictingAbsenceNumbers: z.boolean().optional(),
  effectiveDate: dateSchema.optional(),
  ...lockOverride,
});

function batchBody(
  role: Parameters<typeof canOverrideLockedPeriod>[0],
  input: z.infer<typeof batchInput>,
) {
  return {
    from_academic_period_id: input.fromAcademicPeriodId,
    to_academic_period_id: input.toAcademicPeriodId,
    mode: input.mode,
    class_mappings: input.classMappings?.map((mapping) => ({
      from_class_id: mapping.fromClassId,
      to_class_id: mapping.toClassId,
      action: mapping.action,
    })),
    overrides: input.overrides?.map((override) => ({
      student_id: override.studentId,
      action: override.action,
      to_class_id: override.toClassId,
      exit_status: override.exitStatus,
      absence_number: override.absenceNumber,
      reason: override.reason,
    })),
    clear_conflicting_absence_numbers: input.clearConflictingAbsenceNumbers,
    effective_date: input.effectiveDate,
    ...lockOverrideBody(role, input),
  };
}

export const academicRouter = createTRPCRouter({
  listPeriods: privilegedProcedure.query(() =>
    withOperationErrors(() =>
      fetchCompleteList<AstraAcademicPeriod>("/v1/admin/academic-periods"),
    ),
  ),

  listClasses: privilegedProcedure
    .input(z.object({ academicPeriodId: idSchema.optional() }).optional())
    .query(({ input }) =>
      withOperationErrors(() =>
        fetchCompleteList<AstraClass>(
          `/v1/admin/classes${query({ academic_period_id: input?.academicPeriodId })}`,
        ),
      ),
    ),

  listEnrollments: privilegedProcedure
    .input(
      z
        .object({
          studentId: idSchema.optional(),
          classId: idSchema.optional(),
          academicPeriodId: idSchema.optional(),
          status: z
            .enum([
              "active",
              "transferred",
              "promoted",
              "graduated",
              "archived",
            ])
            .optional(),
        })
        .optional(),
    )
    .query(({ input }) =>
      withOperationErrors(() =>
        fetchCompleteList<AstraEnrollment>(
          `/v1/admin/enrollments${query({
            student_id: input?.studentId,
            class_id: input?.classId,
            academic_period_id: input?.academicPeriodId,
            status: input?.status,
          })}`,
        ),
      ),
    ),

  createPeriod: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(100),
        startDate: dateSchema,
        endDate: dateSchema,
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) =>
      withOperationErrors(() =>
        post<AstraAcademicPeriod>("/v1/admin/academic-periods", {
          name: input.name,
          start_date: input.startDate,
          end_date: input.endDate,
          is_active: input.isActive ?? false,
        }),
      ),
    ),

  updatePeriod: adminProcedure
    .input(
      z.object({
        id: idSchema,
        name: z.string().trim().min(1).max(100).optional(),
        startDate: dateSchema.optional(),
        endDate: dateSchema.optional(),
        ...lockOverride,
      }),
    )
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        astraRequest<AstraAcademicPeriod>(
          `/v1/admin/academic-periods/${encodeURIComponent(input.id)}`,
          {
            method: "PUT",
            body: JSON.stringify({
              name: input.name,
              start_date: input.startDate,
              end_date: input.endDate,
              ...lockOverrideBody(ctx.userRole, input),
            }),
          },
        ),
      ),
    ),

  setActivePeriod: adminProcedure
    .input(z.object({ id: idSchema }))
    .mutation(({ input }) =>
      withOperationErrors(() =>
        post<AstraAcademicPeriod>(
          `/v1/admin/academic-periods/${encodeURIComponent(input.id)}/set-active`,
          {},
        ),
      ),
    ),

  lockPeriod: adminProcedure
    .input(z.object({ id: idSchema, reason: reasonSchema }))
    .mutation(({ input }) =>
      withOperationErrors(() =>
        post<AstraAcademicPeriod>(
          `/v1/admin/academic-periods/${encodeURIComponent(input.id)}/lock`,
          { reason: input.reason },
        ),
      ),
    ),

  unlockPeriod: adminProcedure
    .input(z.object({ id: idSchema, reason: reasonSchema }))
    .mutation(({ input }) =>
      withOperationErrors(() =>
        post<AstraAcademicPeriod>(
          `/v1/admin/academic-periods/${encodeURIComponent(input.id)}/unlock`,
          { reason: input.reason },
        ),
      ),
    ),

  createClass: adminProcedure
    .input(
      z.object({
        academicPeriodId: idSchema,
        name: z.string().trim().min(1).max(100),
        grade: z.number().int().positive().nullable().optional(),
      }),
    )
    .mutation(({ input }) =>
      withOperationErrors(() =>
        post<AstraClass>("/v1/admin/classes", {
          academic_period_id: input.academicPeriodId,
          name: input.name,
          grade: input.grade ?? null,
        }),
      ),
    ),

  updateClass: adminProcedure
    .input(
      z.object({
        id: idSchema,
        name: z.string().trim().min(1).max(100).optional(),
        grade: z.number().int().positive().nullable().optional(),
      }),
    )
    .mutation(({ input }) =>
      withOperationErrors(() =>
        astraRequest<AstraClass>(
          `/v1/admin/classes/${encodeURIComponent(input.id)}`,
          {
            method: "PUT",
            body: JSON.stringify({ name: input.name, grade: input.grade }),
          },
        ),
      ),
    ),

  deleteClass: adminProcedure
    .input(z.object({ id: idSchema, ...lockOverride }))
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        astraRequest<{ id: string }>(
          `/v1/admin/classes/${encodeURIComponent(input.id)}`,
          {
            method: "DELETE",
            body: JSON.stringify(lockOverrideBody(ctx.userRole, input)),
          },
        ),
      ),
    ),

  enrollStudent: adminProcedure
    .input(
      z.object({
        student: studentRef,
        classId: idSchema,
        academicPeriodId: idSchema,
        absenceNumber,
        effectiveDate: dateSchema.optional(),
        ...lockOverride,
      }),
    )
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        post<AstraEnrollment>("/v1/admin/enrollments", {
          student_id: input.student.studentId,
          user_id: input.student.userId,
          class_id: input.classId,
          academic_period_id: input.academicPeriodId,
          absence_number: input.absenceNumber,
          effective_date: input.effectiveDate,
          ...lockOverrideBody(ctx.userRole, input),
        }),
      ),
    ),

  transferStudent: adminProcedure
    .input(
      z.object({
        student: studentRef,
        toClassId: idSchema,
        academicPeriodId: idSchema,
        absenceNumber,
        effectiveDate: dateSchema.optional(),
        ...lockOverride,
      }),
    )
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        post<AstraEnrollment>("/v1/admin/enrollments/transfer", {
          student_id: input.student.studentId,
          user_id: input.student.userId,
          to_class_id: input.toClassId,
          academic_period_id: input.academicPeriodId,
          absence_number: input.absenceNumber,
          effective_date: input.effectiveDate,
          ...lockOverrideBody(ctx.userRole, input),
        }),
      ),
    ),

  promoteStudent: adminProcedure
    .input(
      z.object({
        student: studentRef,
        fromAcademicPeriodId: idSchema,
        toAcademicPeriodId: idSchema,
        toClassId: idSchema,
        absenceNumber,
        effectiveDate: dateSchema.optional(),
        ...lockOverride,
      }),
    )
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        post<AstraEnrollment>("/v1/admin/enrollments/promote", {
          student_id: input.student.studentId,
          user_id: input.student.userId,
          from_academic_period_id: input.fromAcademicPeriodId,
          to_academic_period_id: input.toAcademicPeriodId,
          to_class_id: input.toClassId,
          absence_number: input.absenceNumber,
          effective_date: input.effectiveDate,
          ...lockOverrideBody(ctx.userRole, input),
        }),
      ),
    ),

  exitStudent: adminProcedure
    .input(
      z.object({
        student: studentRef,
        academicPeriodId: idSchema,
        status: z.enum(["graduated", "archived"]).optional(),
        effectiveDate: dateSchema.optional(),
        ...lockOverride,
      }),
    )
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        post<AstraEnrollment>("/v1/admin/enrollments/exit", {
          student_id: input.student.studentId,
          user_id: input.student.userId,
          academic_period_id: input.academicPeriodId,
          status: input.status ?? "archived",
          effective_date: input.effectiveDate,
          ...lockOverrideBody(ctx.userRole, input),
        }),
      ),
    ),

  previewBatchTransition: adminProcedure
    .input(batchInput)
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        post<BatchTransitionPreview>(
          "/v1/admin/enrollments/batch-transition/preview",
          batchBody(ctx.userRole, input),
        ),
      ),
    ),

  commitBatchTransition: adminProcedure
    .input(batchInput.extend({ sourceHash: z.string().trim().min(1).max(128) }))
    .mutation(({ ctx, input }) =>
      withOperationErrors(() =>
        post<{ summary: BatchTransitionPreview["summary"] }>(
          "/v1/admin/enrollments/batch-transition/commit",
          { ...batchBody(ctx.userRole, input), source_hash: input.sourceHash },
        ),
      ),
    ),
});

export type AcademicRouter = typeof academicRouter;
