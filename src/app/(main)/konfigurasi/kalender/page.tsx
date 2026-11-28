"use client";

import { useMemo, useState } from "react";
import { Calendar, Edit, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import type { AstraErrorDetails } from "~/lib/astra/client";
import { isCalendarConflict } from "~/lib/astra/operations-messages";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import {
  formatDateRange,
  groupHolidays,
  parseCalendarConflict,
  type CalendarConflict,
  type HolidayDraft,
  type HolidayEntry,
} from "~/components/kalender/calendar-utils";
import {
  HolidayCreateDialog,
  type PeriodOption,
} from "~/components/kalender/holiday-create-dialog";
import { HolidayEditDialog } from "~/components/kalender/holiday-edit-dialog";
import { HolidayConflictDialog } from "~/components/kalender/holiday-conflict-dialog";

const ALL_PERIODS = "__all__";

export default function KalenderPage() {
  const [selectedPeriod, setSelectedPeriod] = useState(ALL_PERIODS);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    date: string;
    reason: string;
  } | null>(null);
  const [deleting, setDeleting] = useState<HolidayEntry | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    draft: HolidayDraft;
    conflict: CalendarConflict;
  } | null>(null);

  const periodsQuery = api.academic.listPeriods.useQuery();
  const periods: PeriodOption[] = useMemo(
    () =>
      (periodsQuery.data ?? []).map((period) => ({
        id: period.id,
        name: period.name,
        isActive: period.is_active,
      })),
    [periodsQuery.data],
  );
  const periodNameById = useMemo(
    () => new Map(periods.map((period) => [period.id, period.name])),
    [periods],
  );

  const dateRangeInvalid =
    startDate !== "" && endDate !== "" && endDate < startDate;

  const listQuery = api.calendar.list.useQuery(
    {
      academicPeriodId:
        selectedPeriod === ALL_PERIODS ? undefined : selectedPeriod,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    },
    { enabled: !dateRangeInvalid },
  );

  const entries = useMemo(
    () => groupHolidays(listQuery.data ?? []),
    [listQuery.data],
  );

  function handleMutationError(
    error: {
      message: string;
      data?: { astraDetails?: AstraErrorDetails } | null;
    },
    draft?: HolidayDraft,
  ) {
    const details = error.data?.astraDetails;
    if (draft && isCalendarConflict(details)) {
      setCreateOpen(false);
      setPendingConflict({
        draft,
        conflict: parseCalendarConflict(details),
      });
      return;
    }
    toast.error(error.message || "Terjadi kesalahan saat memproses data.");
  }

  const createSingleMutation = api.calendar.createSingle.useMutation({
    onSuccess: () => {
      toast.success("Hari libur berhasil ditambahkan.");
      setCreateOpen(false);
      setPendingConflict(null);
      void listQuery.refetch();
    },
    onError: (error, variables) => {
      handleMutationError(error, {
        mode: "single",
        periodId: variables.academicPeriodId ?? null,
        date: variables.date,
        reason: variables.reason,
      });
    },
  });

  const createRangeMutation = api.calendar.createRange.useMutation({
    onSuccess: (data) => {
      toast.success(
        `${data.items.length} tanggal hari libur berhasil ditambahkan.`,
      );
      setCreateOpen(false);
      setPendingConflict(null);
      void listQuery.refetch();
    },
    onError: (error, variables) => {
      handleMutationError(error, {
        mode: "range",
        periodId: variables.academicPeriodId ?? null,
        startDate: variables.startDate,
        endDate: variables.endDate,
        reason: variables.reason,
      });
    },
  });

  const updateMutation = api.calendar.update.useMutation({
    onSuccess: () => {
      toast.success("Hari libur berhasil diperbarui.");
      setEditing(null);
      void listQuery.refetch();
    },
    onError: (error) => {
      handleMutationError(error);
    },
  });

  const deleteMutation = api.calendar.delete.useMutation({
    onSuccess: () => {
      toast.success("Hari libur berhasil dihapus.");
      setDeleting(null);
      void listQuery.refetch();
    },
    onError: (error) => {
      handleMutationError(error);
    },
  });

  const deleteGroupMutation = api.calendar.deleteGroup.useMutation({
    onSuccess: () => {
      toast.success("Kelompok hari libur berhasil dihapus.");
      setDeleting(null);
      void listQuery.refetch();
    },
    onError: (error) => {
      handleMutationError(error);
    },
  });

  function submitDraft(draft: HolidayDraft, overrideReason?: string) {
    const override = overrideReason
      ? { overrideConflicts: true, overrideReason }
      : {};
    if (draft.mode === "single") {
      createSingleMutation.mutate({
        academicPeriodId: draft.periodId,
        date: draft.date,
        reason: draft.reason,
        ...override,
      });
    } else {
      createRangeMutation.mutate({
        academicPeriodId: draft.periodId,
        startDate: draft.startDate,
        endDate: draft.endDate,
        reason: draft.reason,
        ...override,
      });
    }
  }

  function confirmDelete() {
    if (!deleting) return;
    if (deleting.groupId) {
      deleteGroupMutation.mutate({ groupId: deleting.groupId });
      return;
    }
    const row = deleting.rows[0];
    if (row) deleteMutation.mutate({ id: row.id });
  }

  const isCreating =
    createSingleMutation.isPending || createRangeMutation.isPending;
  const isDeleting = deleteMutation.isPending || deleteGroupMutation.isPending;

  return (
    <div className="container mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="flex items-center gap-3 text-3xl font-bold">
            <div className="bg-primary/10 rounded-lg p-2">
              <Calendar className="text-primary h-7 w-7" />
            </div>
            Kalender Libur
          </h1>
          <p className="text-muted-foreground">
            Kelola hari libur nasional, cuti bersama, dan libur khusus sekolah
          </p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Tambah Hari Libur
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Filter Kalender</CardTitle>
          <CardDescription>
            Saring daftar libur berdasarkan periode akademik atau rentang
            tanggal
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="filter-periode">Periode Akademik</Label>
              <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                <SelectTrigger id="filter-periode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_PERIODS}>Seluruh periode</SelectItem>
                  {periods.map((period) => (
                    <SelectItem key={period.id} value={period.id}>
                      {period.name}
                      {period.isActive ? " (Aktif)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="filter-mulai">Dari Tanggal</Label>
              <Input
                id="filter-mulai"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="filter-selesai">Sampai Tanggal</Label>
              <Input
                id="filter-selesai"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSelectedPeriod(ALL_PERIODS);
                  setStartDate("");
                  setEndDate("");
                }}
              >
                Atur Ulang
              </Button>
            </div>
          </div>
          {dateRangeInvalid ? (
            <p role="alert" className="text-destructive mt-3 text-sm">
              Tanggal selesai tidak boleh sebelum tanggal mulai.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Daftar Hari Libur</CardTitle>
          <CardDescription>
            Rentang tanggal dikelompokkan sebagai satu baris agar mudah dikelola
          </CardDescription>
        </CardHeader>
        <CardContent>
          {listQuery.isLoading ? (
            <div
              className="space-y-3"
              role="status"
              aria-label="Memuat kalender libur"
            >
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : listQuery.error ? (
            <div className="space-y-3 py-6 text-center">
              <p role="alert" className="text-destructive text-sm">
                {listQuery.error.message ||
                  "Daftar hari libur gagal dimuat. Coba lagi beberapa saat."}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void listQuery.refetch()}
              >
                Coba Lagi
              </Button>
            </div>
          ) : entries.length === 0 ? (
            <div className="text-muted-foreground py-10 text-center text-sm">
              Belum ada hari libur pada filter yang dipilih.
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto rounded-md border">
              <Table className="min-w-[640px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Cakupan</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => {
                    const rangeLabel = formatDateRange(
                      entry.startDate,
                      entry.endDate,
                    );
                    const singleRow =
                      entry.groupId === null ? entry.rows[0] : undefined;
                    const periodLabel = entry.periodId
                      ? (periodNameById.get(entry.periodId) ??
                        "Periode tertentu")
                      : "Seluruh periode";
                    return (
                      <TableRow key={entry.key}>
                        <TableCell className="font-medium">
                          <span>{rangeLabel}</span>
                          {entry.groupId ? (
                            <Badge variant="secondary" className="ml-2">
                              {entry.rows.length} hari
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          {rangeLabel} · {entry.reason}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{periodLabel}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            {singleRow ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                aria-label={`Ubah ${rangeLabel}`}
                                onClick={() =>
                                  setEditing({
                                    id: singleRow.id,
                                    date: singleRow.date,
                                    reason: singleRow.reason,
                                  })
                                }
                              >
                                <Edit className="h-3 w-3" />
                                Ubah
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              aria-label={`Hapus ${rangeLabel}`}
                              onClick={() => setDeleting(entry)}
                            >
                              <Trash2 className="h-3 w-3" />
                              {entry.groupId ? "Hapus Kelompok" : "Hapus"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {createOpen ? (
        <HolidayCreateDialog
          open
          onOpenChange={setCreateOpen}
          periods={periods}
          isPending={isCreating}
          onSubmit={(draft) => submitDraft(draft)}
        />
      ) : null}

      {editing ? (
        <HolidayEditDialog
          key={editing.id}
          holiday={editing}
          isPending={updateMutation.isPending}
          onClose={() => setEditing(null)}
          onSubmit={(input) => updateMutation.mutate(input)}
        />
      ) : null}

      {pendingConflict ? (
        <HolidayConflictDialog
          conflict={pendingConflict.conflict}
          isPending={isCreating}
          onCancel={() => setPendingConflict(null)}
          onConfirm={(overrideReason) =>
            submitDraft(pendingConflict.draft, overrideReason)
          }
        />
      ) : null}

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleting?.groupId
                ? "Hapus Kelompok Hari Libur"
                : "Hapus Hari Libur"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `Hapus ${formatDateRange(deleting.startDate, deleting.endDate)} (${deleting.reason})? Tanggal tersebut akan kembali dianggap hari masuk.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                confirmDelete();
              }}
            >
              {isDeleting ? "Menghapus..." : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
