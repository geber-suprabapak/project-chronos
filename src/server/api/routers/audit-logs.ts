import { z } from "zod";
import { astraRequestEnvelope } from "~/lib/astra/client";
import type { AstraAuditLog } from "~/lib/astra/academic-types";
import { withOperationErrors } from "~/server/api/routers/astra-operation-error";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const filterText = z.string().trim().min(1).max(128);

export const auditLogListInput = z
  .object({
    limit: z.number().int().min(1).max(100).default(50),
    offset: z.number().int().min(0).default(0),
    entityType: filterText.optional(),
    action: filterText.optional(),
    actorId: filterText.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .refine(
    (input) =>
      !input.startDate || !input.endDate || input.startDate <= input.endDate,
    {
      message: "Tanggal akhir tidak boleh sebelum tanggal awal.",
      path: ["endDate"],
    },
  );

export function auditLogQuery(input: z.infer<typeof auditLogListInput>) {
  const search = new URLSearchParams({
    limit: String(input.limit),
    offset: String(input.offset),
  });
  const optional = {
    entity_type: input.entityType,
    action: input.action,
    actor_id: input.actorId,
    start_date: input.startDate,
    end_date: input.endDate,
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value) search.set(key, value);
  }
  return search.toString();
}

export const auditLogsRouter = createTRPCRouter({
  list: adminProcedure.input(auditLogListInput).query(async ({ input }) => {
    const response = await withOperationErrors(() =>
      astraRequestEnvelope<AstraAuditLog[]>(
        `/v1/admin/audit-logs?${auditLogQuery(input)}`,
      ),
    );
    return {
      items: response.data.map((log) => ({
        id: log.id,
        actorId: log.actor_id ?? null,
        actorName: log.actor_name ?? null,
        action: log.action,
        entityType: log.entity_type,
        entityId: log.entity_id ?? null,
        details: log.details ?? null,
        requestId: log.request_id ?? null,
        traceId: log.trace_id ?? null,
        createdAt: log.created_at,
      })),
      limit: input.limit,
      offset: input.offset,
      hasMore: response.meta.pagination?.has_more === true,
    };
  }),
});

export type AuditLogsRouter = typeof auditLogsRouter;
