"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Badge } from "~/components/ui/badge";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_ENTITY_OPTIONS,
  actionLabel,
  entityTypeLabel,
} from "~/components/audit-log/action-labels";
import {
  AuditDetailSheet,
  formatWib,
  truncateId,
  type AuditLogItem,
} from "~/components/audit-log/audit-detail-sheet";

const ALL_VALUE = "__all__";
const DEFAULT_LIMIT = 50;

interface AppliedFilters {
  entityType: string;
  action: string;
  actorId: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: AppliedFilters = {
  entityType: ALL_VALUE,
  action: ALL_VALUE,
  actorId: "",
  startDate: "",
  endDate: "",
};

export default function AuditLogPage() {
  const [draft, setDraft] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [limit, setLimit] = useState<number>(DEFAULT_LIMIT);
  const [offset, setOffset] = useState<number>(0);
  const [selected, setSelected] = useState<AuditLogItem | null>(null);

  const draftRangeInvalid =
    draft.startDate !== "" &&
    draft.endDate !== "" &&
    draft.endDate < draft.startDate;

  const listQuery = api.auditLogs.list.useQuery({
    limit,
    offset,
    entityType:
      applied.entityType === ALL_VALUE ? undefined : applied.entityType,
    action: applied.action === ALL_VALUE ? undefined : applied.action,
    actorId: applied.actorId.trim() || undefined,
    startDate: applied.startDate || undefined,
    endDate: applied.endDate || undefined,
  });

  function applyFilters(event: React.FormEvent) {
    event.preventDefault();
    if (draftRangeInvalid) return;
    setOffset(0);
    setApplied(draft);
  }

  function resetFilters() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setOffset(0);
  }

  const items = listQuery.data?.items ?? [];
  const hasMore = listQuery.data?.hasMore ?? false;
  const pageNumber = Math.floor(offset / limit) + 1;

  return (
    <div className="container mx-auto max-w-7xl space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="flex items-center gap-3 text-3xl font-bold">
          <div className="bg-primary/10 rounded-lg p-2">
            <FileText className="text-primary h-7 w-7" />
          </div>
          Catatan Audit
        </h1>
        <p className="text-muted-foreground">
          Riwayat perubahan data dan tindakan administratif dalam sistem
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Filter Catatan</CardTitle>
          <CardDescription>
            Saring riwayat berdasarkan jenis entitas, aksi, aktor, atau rentang
            tanggal
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={applyFilters} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
              <div className="space-y-2">
                <Label htmlFor="audit-entitas">Jenis Entitas</Label>
                <Select
                  value={draft.entityType}
                  onValueChange={(value) =>
                    setDraft((prev) => ({ ...prev, entityType: value }))
                  }
                >
                  <SelectTrigger id="audit-entitas" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>Semua entitas</SelectItem>
                    {AUDIT_ENTITY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="audit-aksi">Aksi</Label>
                <Select
                  value={draft.action}
                  onValueChange={(value) =>
                    setDraft((prev) => ({ ...prev, action: value }))
                  }
                >
                  <SelectTrigger id="audit-aksi" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>Semua aksi</SelectItem>
                    {AUDIT_ACTION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="audit-aktor">ID Aktor</Label>
                <Input
                  id="audit-aktor"
                  value={draft.actorId}
                  maxLength={128}
                  placeholder="Masukkan ID pengguna"
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, actorId: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="audit-dari">Dari Tanggal</Label>
                <Input
                  id="audit-dari"
                  type="date"
                  value={draft.startDate}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="audit-sampai">Sampai Tanggal</Label>
                <Input
                  id="audit-sampai"
                  type="date"
                  value={draft.endDate}
                  min={draft.startDate || undefined}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                />
              </div>
            </div>

            {draftRangeInvalid ? (
              <p role="alert" className="text-destructive text-sm">
                Tanggal akhir tidak boleh sebelum tanggal awal.
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <Button type="submit" disabled={draftRangeInvalid}>
                  Terapkan Filter
                </Button>
                <Button type="button" variant="outline" onClick={resetFilters}>
                  Atur Ulang
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="audit-limit" className="text-sm">
                  Baris per halaman
                </Label>
                <Select
                  value={String(limit)}
                  onValueChange={(value) => {
                    setLimit(Number(value));
                    setOffset(0);
                  }}
                >
                  <SelectTrigger id="audit-limit" className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Riwayat Aktivitas</CardTitle>
          <CardDescription>
            Pilih baris untuk melihat rincian perubahan dalam panel samping
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {listQuery.isLoading ? (
            <div
              className="space-y-3"
              role="status"
              aria-label="Memuat catatan audit"
            >
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : listQuery.error ? (
            <div className="space-y-3 py-6 text-center">
              <p role="alert" className="text-destructive text-sm">
                {listQuery.error.message ||
                  "Catatan audit gagal dimuat. Coba lagi beberapa saat."}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void listQuery.refetch()}
              >
                Coba Lagi
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="text-muted-foreground py-10 text-center text-sm">
              Tidak ada catatan audit yang sesuai dengan filter.
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto rounded-md border">
              <Table className="min-w-[780px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu (WIB)</TableHead>
                    <TableHead>Aktor</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Entitas</TableHead>
                    <TableHead>ID Permintaan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const friendlyAction = actionLabel(item.action);
                    const friendlyEntity = entityTypeLabel(item.entityType);
                    const correlationId = item.requestId ?? item.traceId;
                    return (
                      <TableRow
                        key={item.id}
                        tabIndex={0}
                        className="cursor-pointer"
                        onClick={() => setSelected(item)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelected(item);
                          }
                        }}
                      >
                        <TableCell className="whitespace-nowrap">
                          {formatWib(item.createdAt)}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {item.actorName ?? item.actorId ?? "Sistem"}
                          </div>
                        </TableCell>
                        <TableCell>
                          {friendlyAction ? (
                            <span>{friendlyAction}</span>
                          ) : (
                            <Badge variant="outline" className="font-mono">
                              {item.action}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            {friendlyEntity ? (
                              <span>{friendlyEntity}</span>
                            ) : (
                              <Badge variant="outline" className="font-mono">
                                {item.entityType}
                              </Badge>
                            )}
                            {item.entityId ? (
                              <span
                                className="text-muted-foreground font-mono text-xs"
                                title={item.entityId}
                              >
                                {truncateId(item.entityId, 16)}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className="font-mono text-xs"
                            title={correlationId ?? undefined}
                          >
                            {truncateId(correlationId)}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex items-center justify-between border-t pt-4">
            <p className="text-muted-foreground text-sm">
              Halaman {pageNumber}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={offset === 0 || listQuery.isFetching}
                onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasMore || listQuery.isFetching}
                onClick={() => setOffset((prev) => prev + limit)}
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <AuditDetailSheet item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
