"use client";

import { useState } from "react";
import { Calendar, CheckCircle2, Edit, Lock, Plus, Unlock } from "lucide-react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import type { AstraAcademicPeriod } from "~/lib/astra/academic-types";
import { Alert, AlertDescription } from "~/components/ui/alert";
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
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  formatDateRangeId,
  isLockedPeriodError,
  type ReasonDialogRequest,
} from "~/components/akademik/academic-utils";

interface PeriodsTabProps {
  periods: readonly AstraAcademicPeriod[];
  onRequestReason: (request: ReasonDialogRequest) => void;
}

interface PeriodFormState {
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

const EMPTY_FORM: PeriodFormState = {
  name: "",
  startDate: "",
  endDate: "",
  isActive: false,
};

export function PeriodsTab({ periods, onRequestReason }: PeriodsTabProps) {
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] =
    useState<AstraAcademicPeriod | null>(null);
  const [activatingPeriod, setActivatingPeriod] =
    useState<AstraAcademicPeriod | null>(null);
  const [form, setForm] = useState<PeriodFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  async function invalidateAcademicData() {
    await utils.academic.listPeriods.invalidate();
    await utils.academic.listClasses.invalidate();
    await utils.academic.listEnrollments.invalidate();
  }

  const createMutation = api.academic.createPeriod.useMutation({
    onSuccess: () => {
      toast.success("Periode akademik berhasil ditambahkan.");
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      void invalidateAcademicData();
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const updateMutation = api.academic.updatePeriod.useMutation({
    onSuccess: () => {
      toast.success("Periode akademik berhasil diperbarui.");
      setEditingPeriod(null);
      void invalidateAcademicData();
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        onRequestReason({
          title: "Alasan Perubahan Periode Terkunci",
          description:
            "Periode akademik ini sedang terkunci. Masukkan alasan perubahan untuk tetap menyimpan pembaruan.",
          confirmLabel: "Simpan Perubahan",
          onConfirm: async (reason) => {
            await updateMutation.mutateAsync({
              id: variables.id,
              name: variables.name,
              startDate: variables.startDate,
              endDate: variables.endDate,
              overrideLocked: true,
              reason,
            });
          },
        });
        return;
      }
      toast.error(error.message);
    },
  });

  const setActiveMutation = api.academic.setActivePeriod.useMutation({
    onSuccess: (updated) => {
      toast.success(
        `Periode "${updated.name}" sekarang menjadi periode aktif.`,
      );
      setActivatingPeriod(null);
      void invalidateAcademicData();
    },
    onError: (error) => {
      setActivatingPeriod(null);
      toast.error(error.message);
    },
  });

  const lockMutation = api.academic.lockPeriod.useMutation({
    onSuccess: (updated) => {
      toast.success(`Periode "${updated.name}" berhasil dikunci.`);
      void invalidateAcademicData();
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const unlockMutation = api.academic.unlockPeriod.useMutation({
    onSuccess: (updated) => {
      toast.success(`Kunci periode "${updated.name}" berhasil dibuka.`);
      void invalidateAcademicData();
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  function openCreateDialog() {
    setForm(EMPTY_FORM);
    setFormError(null);
    setCreateOpen(true);
  }

  function openEditDialog(period: AstraAcademicPeriod) {
    setForm({
      name: period.name,
      startDate: period.start_date.slice(0, 10),
      endDate: period.end_date.slice(0, 10),
      isActive: period.is_active,
    });
    setFormError(null);
    setEditingPeriod(period);
  }

  function validateForm(): boolean {
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError("Nama periode wajib diisi.");
      return false;
    }
    if (!form.startDate || !form.endDate) {
      setFormError("Tanggal mulai dan tanggal selesai wajib diisi.");
      return false;
    }
    if (form.endDate < form.startDate) {
      setFormError(
        "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
      );
      return false;
    }
    setFormError(null);
    return true;
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateForm()) return;
    createMutation.mutate({
      name: form.name.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      isActive: form.isActive,
    });
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPeriod || !validateForm()) return;
    updateMutation.mutate({
      id: editingPeriod.id,
      name: form.name.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
    });
  }

  function handleLockToggle(period: AstraAcademicPeriod) {
    if (period.is_locked) {
      onRequestReason({
        title: `Buka Kunci "${period.name}"`,
        description:
          "Masukkan alasan pembukaan kunci periode akademik ini untuk pencatatan riwayat.",
        confirmLabel: "Buka Kunci",
        onConfirm: async (reason) => {
          await unlockMutation.mutateAsync({ id: period.id, reason });
        },
      });
      return;
    }

    onRequestReason({
      title: `Kunci "${period.name}"`,
      description:
        "Periode terkunci akan melindungi data kelas dan penempatan siswa dari perubahan tanpa alasan.",
      confirmLabel: "Kunci Periode",
      onConfirm: async (reason) => {
        await lockMutation.mutateAsync({ id: period.id, reason });
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Calendar className="h-5 w-5" />
              Daftar Periode Akademik
            </CardTitle>
            <CardDescription>
              Kelola tahun ajaran atau semester, periode berjalan, serta
              penguncian data akademik.
            </CardDescription>
          </div>
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Periode
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {periods.length === 0 ? (
          <Alert>
            <AlertDescription>
              Belum ada periode akademik. Tambahkan periode pertama untuk mulai
              mengatur kelas dan penempatan siswa.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="rounded-md border">
            <Table className="min-w-[680px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Periode</TableHead>
                  <TableHead>Rentang Tanggal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.map((period) => (
                  <TableRow key={period.id}>
                    <TableCell>
                      <div className="font-medium">{period.name}</div>
                      {period.is_locked && period.lock_reason ? (
                        <p className="text-xs text-muted-foreground">
                          Alasan kunci: {period.lock_reason}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-sm">
                      {formatDateRangeId(period.start_date, period.end_date)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={period.is_active ? "success" : "secondary"}
                        >
                          {period.is_active ? "Aktif" : "Draf"}
                        </Badge>
                        {period.is_locked ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500/50 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                          >
                            <Lock className="h-3 w-3" />
                            Terkunci
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(period)}
                        >
                          <Edit className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {!period.is_active ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="success"
                            onClick={() => setActivatingPeriod(period)}
                            disabled={setActiveMutation.isPending}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Aktifkan
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleLockToggle(period)}
                          disabled={
                            lockMutation.isPending || unlockMutation.isPending
                          }
                        >
                          {period.is_locked ? (
                            <>
                              <Unlock className="mr-1 h-3.5 w-3.5" />
                              Buka Kunci
                            </>
                          ) : (
                            <>
                              <Lock className="mr-1 h-3.5 w-3.5" />
                              Kunci
                            </>
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Periode Akademik</DialogTitle>
            <DialogDescription>
              Buat periode tahun ajaran atau semester baru. Periode baru akan
              berstatus Draf kecuali langsung diaktifkan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="create-period-name">Nama Periode *</Label>
              <Input
                id="create-period-name"
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Contoh: Semester Ganjil 2026/2027"
                maxLength={100}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="create-period-start">Tanggal Mulai *</Label>
                <Input
                  id="create-period-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-period-end">Tanggal Selesai *</Label>
                <Input
                  id="create-period-end"
                  type="date"
                  value={form.endDate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="create-period-active"
                checked={form.isActive}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({
                    ...prev,
                    isActive: checked === true,
                  }))
                }
              />
              <Label
                htmlFor="create-period-active"
                className="text-sm font-normal"
              >
                Langsung jadikan periode aktif
              </Label>
            </div>

            {formError ? (
              <p className="text-sm font-medium text-destructive">
                {formError}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={createMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={Boolean(editingPeriod)}
        onOpenChange={(open) => {
          if (!open) setEditingPeriod(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Periode Akademik</DialogTitle>
            <DialogDescription>
              Perbarui nama atau rentang tanggal periode akademik.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-period-name">Nama Periode *</Label>
              <Input
                id="edit-period-name"
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                maxLength={100}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edit-period-start">Tanggal Mulai *</Label>
                <Input
                  id="edit-period-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-period-end">Tanggal Selesai *</Label>
                <Input
                  id="edit-period-end"
                  type="date"
                  value={form.endDate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  required
                />
              </div>
            </div>

            {formError ? (
              <p className="text-sm font-medium text-destructive">
                {formError}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingPeriod(null)}
                disabled={updateMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activate Confirmation */}
      <AlertDialog
        open={Boolean(activatingPeriod)}
        onOpenChange={(open) => {
          if (!open) setActivatingPeriod(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aktifkan Periode Akademik</AlertDialogTitle>
            <AlertDialogDescription>
              Jadikan{" "}
              <span className="font-semibold text-foreground">
                {activatingPeriod?.name}
              </span>{" "}
              sebagai periode aktif sekolah? Periode aktif sebelumnya akan
              beralih menjadi tidak aktif.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={setActiveMutation.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={setActiveMutation.isPending}
              onClick={() => {
                if (activatingPeriod) {
                  setActiveMutation.mutate({ id: activatingPeriod.id });
                }
              }}
            >
              {setActiveMutation.isPending ? "Mengaktifkan..." : "Aktifkan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
