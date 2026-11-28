"use client";

import type { RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import {
  actionLabel,
  entityTypeLabel,
} from "~/components/audit-log/action-labels";

export type AuditLogItem = RouterOutputs["auditLogs"]["list"]["items"][number];

const WIB_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatWib(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${WIB_FORMAT.format(parsed)} WIB`;
}

export function truncateId(value: string | null, length = 12): string {
  if (!value) return "—";
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

function CopyableId({ label, value }: { label: string; value: string | null }) {
  if (!value) {
    return (
      <div>
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="text-sm">—</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-muted-foreground text-xs">{label}</p>
      <div className="flex items-center gap-2">
        <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs break-all">
          {value}
        </code>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void navigator.clipboard?.writeText(value)}
        >
          Salin
        </Button>
      </div>
    </div>
  );
}

interface AuditDetailSheetProps {
  item: AuditLogItem | null;
  onClose: () => void;
}

export function AuditDetailSheet({ item, onClose }: AuditDetailSheetProps) {
  const friendlyAction = item ? actionLabel(item.action) : null;
  const friendlyEntity = item ? entityTypeLabel(item.entityType) : null;

  return (
    <Sheet open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Detail Catatan</SheetTitle>
          <SheetDescription>
            Informasi lengkap aktivitas yang tercatat pada sistem
          </SheetDescription>
        </SheetHeader>

        {item ? (
          <div className="space-y-4 px-4 pb-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground text-xs">Waktu</p>
                <p className="text-sm font-medium">
                  {formatWib(item.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Aktor</p>
                <p className="text-sm font-medium">
                  {item.actorName ?? item.actorId ?? "Sistem"}
                </p>
                {item.actorName && item.actorId ? (
                  <p className="text-muted-foreground font-mono text-xs">
                    {item.actorId}
                  </p>
                ) : null}
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Aksi</p>
                {friendlyAction ? (
                  <p className="text-sm font-medium">{friendlyAction}</p>
                ) : (
                  <Badge variant="outline" className="font-mono">
                    {item.action}
                  </Badge>
                )}
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Entitas</p>
                {friendlyEntity ? (
                  <p className="text-sm font-medium">{friendlyEntity}</p>
                ) : (
                  <Badge variant="outline" className="font-mono">
                    {item.entityType}
                  </Badge>
                )}
                {item.entityId ? (
                  <p className="text-muted-foreground font-mono text-xs break-all">
                    {item.entityId}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <CopyableId label="ID Permintaan" value={item.requestId} />
              <CopyableId label="ID Pelacakan" value={item.traceId} />
            </div>

            <div className="space-y-2 border-t pt-3">
              <p className="text-muted-foreground text-xs">Rincian Perubahan</p>
              <pre className="bg-muted max-h-96 overflow-auto rounded-md p-3 font-mono text-xs leading-relaxed">
                {item.details
                  ? JSON.stringify(item.details, null, 2)
                  : "Tidak ada rincian tambahan."}
              </pre>
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
