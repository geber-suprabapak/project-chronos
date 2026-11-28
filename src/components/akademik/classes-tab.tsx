"use client";

import { useMemo, useState } from "react";
import { BookOpen, Edit, Lock, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import type {
  AstraAcademicPeriod,
  AstraClass,
} from "~/lib/astra/academic-types";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  getErrorReasonCode,
  isLockedPeriodError,
  sortClassesByGradeAndName,
  type ReasonDialogRequest,
} from "~/components/akademik/academic-utils";

interface ClassesTabProps {
  periods: readonly AstraAcademicPeriod[];
  onRequestReason: (request: ReasonDialogRequest) => void;
}

export function ClassesTab({ periods, onRequestReason }: ClassesTabProps) {
  const utils = api.useUtils();
  const defaultPeriodId =
    periods.find((p) => p.is_active)?.id ?? periods[0]?.id ?? "";
  const [selectedPeriodId, setSelectedPeriodId] = useState(defaultPeriodId);
  const [searchTerm, setSearchTerm] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<AstraClass | null>(null);
  const [deletingClass, setDeletingClass] = useState<AstraClass | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [className, setClassName] = useState("");
  const [classGrade, setClassGrade] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const activePeriodId = selectedPeriodId || defaultPeriodId;
  const currentPeriod = periods.find((p) => p.id === activePeriodId) ?? null;

  const classesQuery = api.academic.listClasses.useQuery(
    { academicPeriodId: activePeriodId || undefined },
    { enabled: Boolean(activePeriodId) },
  );

  const sortedClasses = useMemo(
    () => sortClassesByGradeAndName(classesQuery.data ?? []),
    [classesQuery.data],
  );

  const filteredClasses = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return sortedClasses;
    return sortedClasses.filter((item) => {
      const gradeLabel = item.grade ? `tingkat ${item.grade}` : "";
      return (
        item.name.toLowerCase().includes(keyword) ||
        gradeLabel.includes(keyword)
      );
    });
  }, [sortedClasses, searchTerm]);

  async function invalidateClassData() {
    await utils.academic.listClasses.invalidate();
    await utils.academic.listEnrollments.invalidate();
  }

  const createMutation = api.academic.createClass.useMutation({
    onSuccess: () => {
      toast.success("Kelas berhasil ditambahkan.");
      setCreateOpen(false);
      void invalidateClassData();
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const updateMutation = api.academic.updateClass.useMutation({
    onSuccess: () => {
      toast.success("Data kelas berhasil diperbarui.");
      setEditingClass(null);
      void invalidateClassData();
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const deleteMutation = api.academic.deleteClass.useMutation({
    onSuccess: () => {
      toast.success("Kelas berhasil dihapus.");
      setDeletingClass(null);
      setDeleteError(null);
      void invalidateClassData();
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        setDeletingClass(null);
        onRequestReason({
          title: "Alasan Penghapusan Kelas",
          description:
            "Periode akademik kelas ini sedang terkunci. Masukkan alasan perubahan untuk melanjutkan penghapusan kelas.",
          confirmLabel: "Hapus Kelas",
          confirmVariant: "destructive",
          onConfirm: async (reason) => {
            await deleteMutation.mutateAsync({
              id: variables.id,
              overrideLocked: true,
              reason,
            });
          },
        });
        return;
      }

      if (getErrorReasonCode(error) === "CLASS_IN_USE") {
        setDeleteError(error.message);
        toast.error(error.message);
        return;
      }

      setDeletingClass(null);
      toast.error(error.message);
    },
  });

  function parseGradeInput() {
    const trimmed = classGrade.trim();
    if (!trimmed) return { valid: true, grade: null };
    if (!/^[1-9][0-9]*$/.test(trimmed)) {
      setFormError("Tingkat harus berupa bilangan bulat positif.");
      return { valid: false, grade: null };
    }
    return { valid: true, grade: Number(trimmed) };
  }

  function openCreate() {
    setClassName("");
    setClassGrade("");
    setFormError(null);
    setCreateOpen(true);
  }

  function openEdit(item: AstraClass) {
    setClassName(item.name);
    setClassGrade(item.grade ? String(item.grade) : "");
    setFormError(null);
    setEditingClass(item);
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activePeriodId) {
      setFormError("Pilih periode akademik terlebih dahulu.");
      return;
    }
    const trimmedName = className.trim();
    if (!trimmedName) {
      setFormError("Nama kelas wajib diisi.");
      return;
    }
    const parsed = parseGradeInput();
    if (!parsed.valid) return;
    setFormError(null);
    createMutation.mutate({
      academicPeriodId: activePeriodId,
      name: trimmedName,
      grade: parsed.grade,
    });
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingClass) return;
    const trimmedName = className.trim();
    if (!trimmedName) {
      setFormError("Nama kelas wajib diisi.");
      return;
    }
    const parsed = parseGradeInput();
    if (!parsed.valid) return;
    setFormError(null);
    updateMutation.mutate({
      id: editingClass.id,
      name: trimmedName,
      grade: parsed.grade,
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="h-5 w-5" />
              Daftar Kelas per Periode
            </CardTitle>
            <CardDescription>
              Kelola daftar kelas dan tingkat pada masing-masing periode
              akademik.
            </CardDescription>
          </div>
          <Button type="button" onClick={openCreate} disabled={!activePeriodId}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Kelas
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {periods.length === 0 ? (
          <Alert>
            <AlertDescription>
              Buat periode akademik terlebih dahulu sebelum menambahkan kelas.
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="w-full space-y-1.5 sm:w-72">
                <Label htmlFor="classes-period-select">Periode Akademik</Label>
                <Select
                  value={activePeriodId}
                  onValueChange={(value) => {
                    setSelectedPeriodId(value);
                    setDeleteError(null);
                  }}
                >
                  <SelectTrigger id="classes-period-select" className="w-full">
                    <SelectValue placeholder="Pilih periode akademik" />
                  </SelectTrigger>
                  <SelectContent>
                    {periods.map((period) => (
                      <SelectItem key={period.id} value={period.id}>
                        {period.name}
                        {period.is_active ? " (Aktif)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="relative flex-1">
                <Label htmlFor="classes-search" className="sr-only">
                  Cari kelas
                </Label>
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                <Input
                  id="classes-search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nama kelas atau tingkat..."
                  className="pl-9"
                />
              </div>
            </div>

            {currentPeriod?.is_locked ? (
              <Alert>
                <Lock className="h-4 w-4" />
                <AlertDescription>
                  Periode{" "}
                  <span className="font-medium">{currentPeriod.name}</span>{" "}
                  sedang terkunci. Menghapus kelas memerlukan alasan perubahan.
                </AlertDescription>
              </Alert>
            ) : null}

            {deleteError ? (
              <Alert variant="destructive">
                <AlertDescription>{deleteError}</AlertDescription>
              </Alert>
            ) : null}

            {classesQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : classesQuery.error ? (
              <Alert variant="destructive">
                <AlertDescription className="flex items-center justify-between gap-4">
                  <span>{classesQuery.error.message}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void classesQuery.refetch()}
                  >
                    Coba Lagi
                  </Button>
                </AlertDescription>
              </Alert>
            ) : filteredClasses.length === 0 ? (
              <Alert>
                <AlertDescription>
                  {searchTerm.trim()
                    ? "Tidak ada kelas yang sesuai dengan pencarian."
                    : "Belum ada kelas pada periode akademik ini."}
                </AlertDescription>
              </Alert>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Kelas</TableHead>
                      <TableHead>Tingkat</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClasses.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">
                          {item.name}
                        </TableCell>
                        <TableCell>
                          {item.grade ? (
                            <Badge variant="secondary">
                              Tingkat {item.grade}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openEdit(item)}
                            >
                              <Edit className="mr-1 h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingClass(item);
                              }}
                            >
                              <Trash2 className="mr-1 h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </CardContent>

      {/* Create Class Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Kelas</DialogTitle>
            <DialogDescription>
              Tambahkan kelas baru ke periode{" "}
              <span className="font-medium text-foreground">
                {currentPeriod?.name ?? "-"}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="create-class-name">Nama Kelas *</Label>
              <Input
                id="create-class-name"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Contoh: X IPA 1"
                maxLength={100}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-class-grade">Tingkat (Opsional)</Label>
              <Input
                id="create-class-grade"
                type="number"
                min={1}
                value={classGrade}
                onChange={(e) => setClassGrade(e.target.value)}
                placeholder="Contoh: 10"
              />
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

      {/* Edit Class Dialog */}
      <Dialog
        open={Boolean(editingClass)}
        onOpenChange={(open) => {
          if (!open) setEditingClass(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Kelas</DialogTitle>
            <DialogDescription>
              Ubah nama atau tingkat kelas pada periode yang dipilih.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-class-name">Nama Kelas *</Label>
              <Input
                id="edit-class-name"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                maxLength={100}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-class-grade">Tingkat (Opsional)</Label>
              <Input
                id="edit-class-grade"
                type="number"
                min={1}
                value={classGrade}
                onChange={(e) => setClassGrade(e.target.value)}
                placeholder="Kosongkan jika tidak diatur"
              />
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
                onClick={() => setEditingClass(null)}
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

      {/* Delete Class Confirmation */}
      <AlertDialog
        open={Boolean(deletingClass)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingClass(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Kelas</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus kelas{" "}
              <span className="font-semibold text-foreground">
                {deletingClass?.name}
              </span>
              ? Kelas yang masih dipakai oleh siswa, jadwal, atau lokasi tidak
              dapat dihapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deletingClass) {
                  deleteMutation.mutate({ id: deletingClass.id });
                }
              }}
            >
              {deleteMutation.isPending ? "Menghapus..." : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
