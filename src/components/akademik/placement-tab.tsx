"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import type {
  AstraAcademicPeriod,
  AstraEnrollment,
} from "~/lib/astra/academic-types";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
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
  ABSENCE_NUMBER_REGEX,
  buildStudentRef,
  enrollmentStatusLabel,
  isLockedPeriodError,
  PAGE_SIZE,
  sortClassesByGradeAndName,
  studentRowKey,
  type ReasonDialogRequest,
} from "~/components/akademik/academic-utils";

interface PlacementTabProps {
  periods: readonly AstraAcademicPeriod[];
  onRequestReason: (request: ReasonDialogRequest) => void;
}

type PlacementAction = "enroll" | "transfer" | "promote" | "exit";

const ALL_VALUE = "__all__";

function parsePlacementAction(value: string): PlacementAction {
  if (
    value === "enroll" ||
    value === "transfer" ||
    value === "promote" ||
    value === "exit"
  ) {
    return value;
  }
  return "transfer";
}

function parseExitStatus(value: string): "graduated" | "archived" {
  return value === "graduated" ? "graduated" : "archived";
}

export function PlacementTab({ periods, onRequestReason }: PlacementTabProps) {
  const utils = api.useUtils();
  const activePeriodId =
    periods.find((p) => p.is_active)?.id ?? periods[0]?.id ?? "";

  const [filterPeriodId, setFilterPeriodId] = useState(
    activePeriodId || ALL_VALUE,
  );
  const [filterClassId, setFilterClassId] = useState(ALL_VALUE);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const [selectedStudent, setSelectedStudent] =
    useState<AstraEnrollment | null>(null);
  const [action, setAction] = useState<PlacementAction>("transfer");
  const [fromPeriodId, setFromPeriodId] = useState(activePeriodId);
  const [targetPeriodId, setTargetPeriodId] = useState(activePeriodId);
  const [targetClassId, setTargetClassId] = useState("");
  const [absenceNumber, setAbsenceNumber] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [exitStatus, setExitStatus] = useState<"graduated" | "archived">(
    "archived",
  );
  const [formError, setFormError] = useState<string | null>(null);

  const effectiveFilterPeriod =
    filterPeriodId === ALL_VALUE ? undefined : filterPeriodId;

  const filterClassesQuery = api.academic.listClasses.useQuery(
    { academicPeriodId: effectiveFilterPeriod },
    { enabled: Boolean(effectiveFilterPeriod) },
  );

  const targetClassesQuery = api.academic.listClasses.useQuery(
    { academicPeriodId: targetPeriodId || undefined },
    { enabled: Boolean(targetPeriodId) && action !== "exit" },
  );

  const enrollmentsQuery = api.academic.listEnrollments.useQuery({
    academicPeriodId: effectiveFilterPeriod,
    classId: filterClassId === ALL_VALUE ? undefined : filterClassId,
  });

  const periodNameById = useMemo(
    () => new Map(periods.map((p) => [p.id, p.name])),
    [periods],
  );

  const sortedFilterClasses = useMemo(
    () => sortClassesByGradeAndName(filterClassesQuery.data ?? []),
    [filterClassesQuery.data],
  );

  const sortedTargetClasses = useMemo(
    () => sortClassesByGradeAndName(targetClassesQuery.data ?? []),
    [targetClassesQuery.data],
  );

  const filteredRows = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const rows = enrollmentsQuery.data ?? [];
    if (!keyword) return rows;
    return rows.filter((row) => {
      const nis = (row.nis ?? "").toLowerCase();
      const name = (row.student_name ?? "").toLowerCase();
      const className = (row.class_name ?? "").toLowerCase();
      return (
        nis.includes(keyword) ||
        name.includes(keyword) ||
        className.includes(keyword)
      );
    });
  }, [enrollmentsQuery.data, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  async function invalidatePlacementData() {
    await utils.academic.listEnrollments.invalidate();
    await utils.academic.listClasses.invalidate();
  }

  const enrollMutation = api.academic.enrollStudent.useMutation({
    onSuccess: () => {
      toast.success("Siswa berhasil ditempatkan ke kelas.");
      void invalidatePlacementData();
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        onRequestReason({
          title: "Alasan Penempatan Siswa",
          description:
            "Periode akademik tujuan sedang terkunci. Masukkan alasan perubahan untuk melanjutkan penempatan siswa.",
          confirmLabel: "Tempatkan Siswa",
          onConfirm: async (reason) => {
            await enrollMutation.mutateAsync({
              student: variables.student,
              classId: variables.classId,
              academicPeriodId: variables.academicPeriodId,
              absenceNumber: variables.absenceNumber,
              effectiveDate: variables.effectiveDate,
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

  const transferMutation = api.academic.transferStudent.useMutation({
    onSuccess: () => {
      toast.success("Siswa berhasil dipindahkan ke kelas baru.");
      void invalidatePlacementData();
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        onRequestReason({
          title: "Alasan Perpindahan Kelas",
          description:
            "Periode akademik ini sedang terkunci. Masukkan alasan perubahan untuk melanjutkan perpindahan kelas.",
          confirmLabel: "Pindahkan Siswa",
          onConfirm: async (reason) => {
            await transferMutation.mutateAsync({
              student: variables.student,
              toClassId: variables.toClassId,
              academicPeriodId: variables.academicPeriodId,
              absenceNumber: variables.absenceNumber,
              effectiveDate: variables.effectiveDate,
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

  const promoteMutation = api.academic.promoteStudent.useMutation({
    onSuccess: () => {
      toast.success("Siswa berhasil dinaikkan/dilanjutkan ke periode tujuan.");
      void invalidatePlacementData();
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        onRequestReason({
          title: "Alasan Kenaikan / Lanjut Periode",
          description:
            "Salah satu periode akademik sedang terkunci. Masukkan alasan perubahan untuk melanjutkan.",
          confirmLabel: "Simpan Perubahan",
          onConfirm: async (reason) => {
            await promoteMutation.mutateAsync({
              student: variables.student,
              fromAcademicPeriodId: variables.fromAcademicPeriodId,
              toAcademicPeriodId: variables.toAcademicPeriodId,
              toClassId: variables.toClassId,
              absenceNumber: variables.absenceNumber,
              effectiveDate: variables.effectiveDate,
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

  const exitMutation = api.academic.exitStudent.useMutation({
    onSuccess: () => {
      toast.success("Status akhir siswa berhasil diperbarui.");
      void invalidatePlacementData();
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        onRequestReason({
          title: "Alasan Perubahan Status Siswa",
          description:
            "Periode akademik ini sedang terkunci. Masukkan alasan perubahan untuk melanjutkan.",
          confirmLabel: "Simpan Status",
          onConfirm: async (reason) => {
            await exitMutation.mutateAsync({
              student: variables.student,
              academicPeriodId: variables.academicPeriodId,
              status: variables.status,
              effectiveDate: variables.effectiveDate,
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

  const isMutating =
    enrollMutation.isPending ||
    transferMutation.isPending ||
    promoteMutation.isPending ||
    exitMutation.isPending;

  function handleSelectStudent(row: AstraEnrollment) {
    setSelectedStudent(row);
    setFromPeriodId(row.academic_period_id);
    setTargetPeriodId(row.academic_period_id);
    setTargetClassId("");
    setAbsenceNumber(row.absence_number ?? "");
    setFormError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent) {
      setFormError("Pilih siswa dari daftar terlebih dahulu.");
      return;
    }
    const studentRef = buildStudentRef(selectedStudent);
    if (!studentRef) {
      setFormError("Data identitas siswa tidak lengkap.");
      return;
    }

    const trimmedAbsence = absenceNumber.trim();
    if (trimmedAbsence && !ABSENCE_NUMBER_REGEX.test(trimmedAbsence)) {
      setFormError("Nomor absen harus berupa angka bulat positif (mulai 1).");
      return;
    }

    if (!targetPeriodId) {
      setFormError("Periode akademik wajib dipilih.");
      return;
    }

    if (action !== "exit" && !targetClassId) {
      setFormError("Kelas tujuan wajib dipilih.");
      return;
    }

    if (action === "promote") {
      if (!fromPeriodId) {
        setFormError("Periode asal wajib dipilih.");
        return;
      }
      if (fromPeriodId === targetPeriodId) {
        setFormError("Periode tujuan harus berbeda dari periode asal.");
        return;
      }
    }

    setFormError(null);
    const optionalAbsence = trimmedAbsence || undefined;
    const optionalDate = effectiveDate || undefined;

    if (action === "enroll") {
      enrollMutation.mutate({
        student: studentRef,
        academicPeriodId: targetPeriodId,
        classId: targetClassId,
        absenceNumber: optionalAbsence,
        effectiveDate: optionalDate,
      });
      return;
    }

    if (action === "transfer") {
      transferMutation.mutate({
        student: studentRef,
        academicPeriodId: targetPeriodId,
        toClassId: targetClassId,
        absenceNumber: optionalAbsence,
        effectiveDate: optionalDate,
      });
      return;
    }

    if (action === "promote") {
      promoteMutation.mutate({
        student: studentRef,
        fromAcademicPeriodId: fromPeriodId,
        toAcademicPeriodId: targetPeriodId,
        toClassId: targetClassId,
        absenceNumber: optionalAbsence,
        effectiveDate: optionalDate,
      });
      return;
    }

    exitMutation.mutate({
      student: studentRef,
      academicPeriodId: targetPeriodId,
      status: exitStatus,
      effectiveDate: optionalDate,
    });
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Student Picker */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Search className="h-5 w-5" />
            Cari Siswa
          </CardTitle>
          <CardDescription>
            Cari siswa berdasarkan NIS atau nama dalam suatu periode, lalu pilih
            untuk mengatur penempatan kelasnya.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="placement-filter-period">Periode Pencarian</Label>
              <Select
                value={filterPeriodId}
                onValueChange={(value) => {
                  setFilterPeriodId(value);
                  setFilterClassId(ALL_VALUE);
                  setPage(1);
                }}
              >
                <SelectTrigger id="placement-filter-period" className="w-full">
                  <SelectValue placeholder="Pilih periode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua Periode</SelectItem>
                  {periods.map((period) => (
                    <SelectItem key={period.id} value={period.id}>
                      {period.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="placement-filter-class">Filter Kelas</Label>
              <Select
                value={filterClassId}
                onValueChange={(value) => {
                  setFilterClassId(value);
                  setPage(1);
                }}
                disabled={!effectiveFilterPeriod}
              >
                <SelectTrigger id="placement-filter-class" className="w-full">
                  <SelectValue placeholder="Semua kelas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua Kelas</SelectItem>
                  {sortedFilterClasses.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="placement-search">NIS / Nama Siswa</Label>
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                <Input
                  id="placement-search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari NIS atau nama..."
                  className="pl-9"
                />
              </div>
            </div>
          </div>

          {enrollmentsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : enrollmentsQuery.error ? (
            <Alert variant="destructive">
              <AlertDescription className="flex items-center justify-between gap-4">
                <span>{enrollmentsQuery.error.message}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void enrollmentsQuery.refetch()}
                >
                  Coba Lagi
                </Button>
              </AlertDescription>
            </Alert>
          ) : pagedRows.length === 0 ? (
            <Alert>
              <AlertDescription>
                Tidak ada data siswa yang sesuai dengan filter pencarian.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="rounded-md border">
                <Table className="min-w-[600px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>NIS</TableHead>
                      <TableHead>Nama Siswa</TableHead>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedRows.map((row) => {
                      const isSelected = selectedStudent?.id === row.id;
                      const key = `${row.id}-${studentRowKey(row)}`;
                      return (
                        <TableRow
                          key={key}
                          data-state={isSelected ? "selected" : undefined}
                        >
                          <TableCell className="font-mono text-xs">
                            {row.nis ?? "-"}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {row.student_name ?? "-"}
                            </div>
                            {row.user_id === null ? (
                              <Badge variant="outline" className="mt-1 text-xs">
                                Belum Terhubung Akun
                              </Badge>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm">
                              {row.class_name ?? "-"}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.period_name ??
                                periodNameById.get(row.academic_period_id) ??
                                ""}
                              {row.absence_number
                                ? ` • Absen ${row.absence_number}`
                                : ""}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                row.status === "active"
                                  ? "success"
                                  : "secondary"
                              }
                            >
                              {enrollmentStatusLabel(row.status)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? "default" : "outline"}
                              onClick={() => handleSelectStudent(row)}
                            >
                              {isSelected ? "Dipilih" : "Pilih"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredRows.length)} dari{" "}
                  {filteredRows.length} data siswa
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </Button>
                  <span>
                    Halaman {safePage} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Right: Single-Student Action Form */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="h-5 w-5" />
            Penempatan Siswa
          </CardTitle>
          <CardDescription>
            Tempatkan siswa ke kelas, pindahkan kelas, naikkan ke periode baru,
            atau ubah status kelulusan/keluar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!selectedStudent ? (
            <Alert>
              <UserCheck className="h-4 w-4" />
              <AlertDescription>
                Pilih salah satu siswa pada tabel di sebelah kiri untuk mengatur
                penempatan kelasnya.
              </AlertDescription>
            </Alert>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-md border bg-muted/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {selectedStudent.student_name ?? "Tanpa Nama"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      NIS: {selectedStudent.nis ?? "-"} • Kelas saat ini:{" "}
                      {selectedStudent.class_name ?? "-"}
                    </p>
                  </div>
                  {selectedStudent.user_id === null ? (
                    <Badge variant="outline">Belum Terhubung Akun</Badge>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="placement-action">Tindakan *</Label>
                <Select
                  value={action}
                  onValueChange={(value) => {
                    setAction(parsePlacementAction(value));
                    setFormError(null);
                  }}
                >
                  <SelectTrigger id="placement-action" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transfer">
                      Pindah Kelas (Periode Sama)
                    </SelectItem>
                    <SelectItem value="enroll">
                      Tempatkan ke Kelas Baru
                    </SelectItem>
                    <SelectItem value="promote">
                      Naik / Lanjut ke Periode Lain
                    </SelectItem>
                    <SelectItem value="exit">Keluarkan / Luluskan</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {action === "promote" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="placement-from-period">Periode Asal *</Label>
                  <Select value={fromPeriodId} onValueChange={setFromPeriodId}>
                    <SelectTrigger
                      id="placement-from-period"
                      className="w-full"
                    >
                      <SelectValue placeholder="Pilih periode asal" />
                    </SelectTrigger>
                    <SelectContent>
                      {periods.map((period) => (
                        <SelectItem key={period.id} value={period.id}>
                          {period.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="placement-target-period">
                  {action === "promote"
                    ? "Periode Tujuan *"
                    : "Periode Akademik *"}
                </Label>
                <Select
                  value={targetPeriodId}
                  onValueChange={(value) => {
                    setTargetPeriodId(value);
                    setTargetClassId("");
                  }}
                >
                  <SelectTrigger
                    id="placement-target-period"
                    className="w-full"
                  >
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

              {action === "exit" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="placement-exit-status">Status Akhir *</Label>
                  <Select
                    value={exitStatus}
                    onValueChange={(value) =>
                      setExitStatus(parseExitStatus(value))
                    }
                  >
                    <SelectTrigger
                      id="placement-exit-status"
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="graduated">Lulus (Alumni)</SelectItem>
                      <SelectItem value="archived">
                        Keluar / Nonaktif
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="placement-target-class">
                      Kelas Tujuan *
                    </Label>
                    <Select
                      value={targetClassId}
                      onValueChange={setTargetClassId}
                      disabled={!targetPeriodId || targetClassesQuery.isLoading}
                    >
                      <SelectTrigger
                        id="placement-target-class"
                        className="w-full"
                      >
                        <SelectValue
                          placeholder={
                            targetClassesQuery.isLoading
                              ? "Memuat kelas..."
                              : "Pilih kelas tujuan"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {sortedTargetClasses.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}
                            {item.grade ? ` (Tingkat ${item.grade})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="placement-absence-number">
                      Nomor Absen (Opsional)
                    </Label>
                    <Input
                      id="placement-absence-number"
                      value={absenceNumber}
                      onChange={(e) => setAbsenceNumber(e.target.value)}
                      placeholder="Contoh: 12 (kosongkan jika otomatis)"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="placement-effective-date">
                  Tanggal Efektif (Opsional)
                </Label>
                <Input
                  id="placement-effective-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                />
              </div>

              {formError ? (
                <p className="text-sm font-medium text-destructive">
                  {formError}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={isMutating}>
                {isMutating ? "Menyimpan..." : "Simpan Penempatan"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
