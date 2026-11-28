"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import type {
  AstraAcademicPeriod,
  AstraClass,
  BatchTransitionItem,
  BatchTransitionMode,
  BatchTransitionPreview,
} from "~/lib/astra/academic-types";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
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
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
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
import { Textarea } from "~/components/ui/textarea";
import {
  getErrorReasonCode,
  isLockedPeriodError,
  MAX_REASON_LENGTH,
  MIN_REASON_LENGTH,
  PAGE_SIZE,
  sortClassesByGradeAndName,
  type ReasonDialogRequest,
} from "~/components/akademik/academic-utils";

interface BatchTransitionTabProps {
  periods: readonly AstraAcademicPeriod[];
  onRequestReason: (request: ReasonDialogRequest) => void;
}

interface ClassMappingDraft {
  fromClassId: string;
  fromClassName: string;
  fromGrade: number | null;
  toClassId: string | null;
  action: "promote" | "continue" | "graduate";
  studentCount: number;
}

interface StudentOverrideDraft {
  studentId: string;
  action: "retain" | "transfer" | "exit";
  toClassId: string | null;
  exitStatus?: "graduated" | "archived";
}

type RowActionChoice =
  "default" | "retain" | "transfer" | "exit_graduated" | "exit_archived";

type StudentFilterMode = "all" | "conflicts" | "adjusted";

const NO_CLASS_VALUE = "__none__";

function parseTransitionMode(value: string): BatchTransitionMode {
  return value === "continue_semester"
    ? "continue_semester"
    : "promote_to_next_year";
}

function parseClassMappingAction(
  value: string,
): "promote" | "continue" | "graduate" {
  if (value === "continue" || value === "graduate") return value;
  return "promote";
}

function parseStudentFilterMode(value: string): StudentFilterMode {
  if (value === "conflicts" || value === "adjusted") return value;
  return "all";
}

function parseRowActionChoice(value: string): RowActionChoice {
  if (
    value === "retain" ||
    value === "transfer" ||
    value === "exit_graduated" ||
    value === "exit_archived"
  ) {
    return value;
  }
  return "default";
}

function initialClassMappingsFromPreview(
  previewData: BatchTransitionPreview,
  mode: BatchTransitionMode,
): ClassMappingDraft[] {
  const seenIds = new Set<string>();
  const rows: ClassMappingDraft[] = previewData.class_mappings.map((m) => {
    seenIds.add(m.from_class_id);
    return {
      fromClassId: m.from_class_id,
      fromClassName: m.from_class_name,
      fromGrade: m.from_grade,
      toClassId: m.to_class_id,
      action: m.action,
      studentCount: m.student_count,
    };
  });

  const defaultAction =
    mode === "promote_to_next_year" ? "promote" : "continue";
  for (const unmapped of previewData.unmapped_classes) {
    if (!seenIds.has(unmapped.class_id)) {
      rows.push({
        fromClassId: unmapped.class_id,
        fromClassName: unmapped.name,
        fromGrade: unmapped.grade,
        toClassId: null,
        action: defaultAction,
        studentCount: unmapped.student_count,
      });
    }
  }
  return rows;
}

function rowChoiceFromOverride(
  entry: StudentOverrideDraft | undefined,
): RowActionChoice {
  if (!entry) return "default";
  if (entry.action === "retain") return "retain";
  if (entry.action === "transfer") return "transfer";
  return entry.exitStatus === "graduated" ? "exit_graduated" : "exit_archived";
}

function defaultActionLabel(action: BatchTransitionItem["action"]): string {
  switch (action) {
    case "promote":
      return "Naik Kelas (Bawaan)";
    case "continue":
      return "Lanjut Semester (Bawaan)";
    case "graduate":
      return "Lulus (Bawaan)";
    case "retain":
      return "Tinggal Kelas";
    case "transfer":
      return "Pindah Kelas";
    case "exit":
      return "Keluar";
  }
}

export function BatchTransitionTab({
  periods,
  onRequestReason,
}: BatchTransitionTabProps) {
  const utils = api.useUtils();
  const activePeriod = periods.find((p) => p.is_active) ?? periods[0];

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fromPeriodId, setFromPeriodId] = useState(activePeriod?.id ?? "");
  const [toPeriodId, setToPeriodId] = useState(
    periods.find((p) => p.id !== activePeriod?.id)?.id ?? "",
  );
  const [mode, setMode] = useState<BatchTransitionMode>("promote_to_next_year");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [step1Error, setStep1Error] = useState<string | null>(null);

  const [previewData, setPreviewData] = useState<BatchTransitionPreview | null>(
    null,
  );
  const [classMappings, setClassMappings] = useState<ClassMappingDraft[]>([]);
  const [overridesMap, setOverridesMap] = useState<
    Record<string, StudentOverrideDraft>
  >({});
  const [clearConflictingAbsenceNumbers, setClearConflictingAbsenceNumbers] =
    useState(false);
  const [hasPendingEdits, setHasPendingEdits] = useState(false);
  const [staleMessage, setStaleMessage] = useState<string | null>(null);

  const [studentSearch, setStudentSearch] = useState("");
  const [studentFilter, setStudentFilter] = useState<StudentFilterMode>("all");
  const [page, setPage] = useState(1);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmReason, setConfirmReason] = useState("");
  const [confirmReasonError, setConfirmReasonError] = useState<string | null>(
    null,
  );
  const [completedSummary, setCompletedSummary] = useState<
    BatchTransitionPreview["summary"] | null
  >(null);

  const targetClassesQuery = api.academic.listClasses.useQuery(
    { academicPeriodId: toPeriodId || undefined },
    { enabled: Boolean(toPeriodId) },
  );

  const sortedTargetClasses = useMemo(
    () => sortClassesByGradeAndName(targetClassesQuery.data ?? []),
    [targetClassesQuery.data],
  );

  const classGradeById = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const item of classMappings) {
      map.set(item.fromClassId, item.fromGrade);
    }
    return map;
  }, [classMappings]);

  const previewMutation = api.academic.previewBatchTransition.useMutation({
    onSuccess: (data, variables) => {
      setPreviewData(data);
      setClassMappings(initialClassMappingsFromPreview(data, variables.mode));
      setHasPendingEdits(false);
      setStaleMessage(null);
      setCompletedSummary(null);
      setStep(2);
    },
    onError: (error, variables) => {
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        onRequestReason({
          title: "Alasan Pratinjau Periode Terkunci",
          description:
            "Salah satu periode berstatus terkunci. Masukkan alasan perubahan untuk memuat pratinjau.",
          confirmLabel: "Muat Pratinjau",
          onConfirm: async (reason) => {
            await previewMutation.mutateAsync({
              ...variables,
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

  const commitMutation = api.academic.commitBatchTransition.useMutation({
    onSuccess: (result) => {
      setConfirmOpen(false);
      setCompletedSummary(result.summary);
      setStep(3);
      toast.success(
        `Kenaikan & perpindahan kelas berhasil diterapkan untuk ${result.summary.total} siswa.`,
      );
      void utils.academic.listPeriods.invalidate();
      void utils.academic.listClasses.invalidate();
      void utils.academic.listEnrollments.invalidate();
    },
    onError: (error, variables) => {
      const reasonCode = getErrorReasonCode(error);
      if (reasonCode === "STALE_PREVIEW") {
        setConfirmOpen(false);
        setStaleMessage(error.message);
        toast.error(error.message);
        return;
      }
      if (isLockedPeriodError(error) && !variables.overrideLocked) {
        setConfirmOpen(false);
        onRequestReason({
          title: "Alasan Penerapan Periode Terkunci",
          description:
            "Salah satu periode berstatus terkunci. Masukkan alasan perubahan untuk menerapkan kenaikan & perpindahan kelas.",
          confirmLabel: "Terapkan Perubahan",
          onConfirm: async (reason) => {
            await commitMutation.mutateAsync({
              ...variables,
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

  function buildPayload(includeAdjustments: boolean) {
    const overridesList = Object.values(overridesMap).map((item) => ({
      studentId: item.studentId,
      action: item.action,
      toClassId: item.action === "exit" ? null : item.toClassId,
      exitStatus: item.exitStatus,
    }));

    return {
      fromAcademicPeriodId: fromPeriodId,
      toAcademicPeriodId: toPeriodId,
      mode,
      classMappings: includeAdjustments
        ? classMappings.map((m) => ({
            fromClassId: m.fromClassId,
            toClassId: m.action === "graduate" ? null : m.toClassId,
            action: m.action,
          }))
        : undefined,
      overrides:
        includeAdjustments && overridesList.length > 0
          ? overridesList
          : undefined,
      clearConflictingAbsenceNumbers: includeAdjustments
        ? clearConflictingAbsenceNumbers
        : undefined,
      effectiveDate: effectiveDate || undefined,
    };
  }

  function handleStartPreview(e: React.FormEvent) {
    e.preventDefault();
    if (!fromPeriodId || !toPeriodId) {
      setStep1Error("Periode asal dan periode tujuan wajib dipilih.");
      return;
    }
    if (fromPeriodId === toPeriodId) {
      setStep1Error("Periode tujuan harus berbeda dari periode asal.");
      return;
    }
    setStep1Error(null);
    setOverridesMap({});
    setClearConflictingAbsenceNumbers(false);
    previewMutation.mutate(buildPayload(false));
  }

  function handleRefreshPreview() {
    previewMutation.mutate(buildPayload(true));
  }

  function handleClassMappingChange(
    fromClassId: string,
    next: Partial<Pick<ClassMappingDraft, "action" | "toClassId">>,
  ) {
    setClassMappings((prev) =>
      prev.map((row) => {
        if (row.fromClassId !== fromClassId) return row;
        const updatedAction = next.action ?? row.action;
        const updatedTarget =
          updatedAction === "graduate"
            ? null
            : next.toClassId !== undefined
              ? next.toClassId
              : row.toClassId;
        return {
          ...row,
          action: updatedAction,
          toClassId: updatedTarget,
        };
      }),
    );
    setHasPendingEdits(true);
  }

  function sameGradeClassesForItem(
    item: BatchTransitionItem,
  ): readonly AstraClass[] {
    const sourceGrade = classGradeById.get(item.from_class_id) ?? null;
    if (sourceGrade === null) return sortedTargetClasses;
    const matched = sortedTargetClasses.filter((c) => c.grade === sourceGrade);
    return matched.length > 0 ? matched : sortedTargetClasses;
  }

  function handleRowActionChange(
    item: BatchTransitionItem,
    choice: RowActionChoice,
  ) {
    setOverridesMap((prev) => {
      const next = { ...prev };
      if (choice === "default") {
        delete next[item.student_id];
        return next;
      }
      if (choice === "retain") {
        const candidates = sameGradeClassesForItem(item);
        next[item.student_id] = {
          studentId: item.student_id,
          action: "retain",
          toClassId: candidates[0]?.id ?? null,
        };
        return next;
      }
      if (choice === "transfer") {
        next[item.student_id] = {
          studentId: item.student_id,
          action: "transfer",
          toClassId: item.to_class_id ?? sortedTargetClasses[0]?.id ?? null,
        };
        return next;
      }
      next[item.student_id] = {
        studentId: item.student_id,
        action: "exit",
        toClassId: null,
        exitStatus: choice === "exit_graduated" ? "graduated" : "archived",
      };
      return next;
    });
    setHasPendingEdits(true);
  }

  function handleRowTargetClassChange(studentId: string, toClassId: string) {
    setOverridesMap((prev) => {
      const existing = prev[studentId];
      if (!existing) return prev;
      return {
        ...prev,
        [studentId]: {
          ...existing,
          toClassId,
        },
      };
    });
    setHasPendingEdits(true);
  }

  const filteredItems = useMemo(() => {
    const items = previewData?.items ?? [];
    const keyword = studentSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (studentFilter === "conflicts" && !item.conflict) return false;
      if (studentFilter === "adjusted" && !overridesMap[item.student_id]) {
        return false;
      }
      if (!keyword) return true;
      return (
        (item.nis ?? "").toLowerCase().includes(keyword) ||
        (item.full_name ?? "").toLowerCase().includes(keyword) ||
        item.from_class_name.toLowerCase().includes(keyword) ||
        (item.to_class_name ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [previewData?.items, studentSearch, studentFilter, overridesMap]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  function openConfirmDialog() {
    setConfirmReason("");
    setConfirmReasonError(null);
    setConfirmOpen(true);
  }

  function handleCommit() {
    if (!previewData) return;

    const needsReason = previewData.requires_lock_override;
    const trimmedReason = confirmReason.trim();
    if (needsReason && trimmedReason.length < MIN_REASON_LENGTH) {
      setConfirmReasonError(
        `Alasan perubahan minimal ${MIN_REASON_LENGTH} karakter.`,
      );
      return;
    }

    setConfirmReasonError(null);
    commitMutation.mutate({
      ...buildPayload(true),
      sourceHash: previewData.source_hash,
      overrideLocked: needsReason ? true : undefined,
      reason: needsReason ? trimmedReason : undefined,
    });
  }

  function resetWizard() {
    setStep(1);
    setPreviewData(null);
    setClassMappings([]);
    setOverridesMap({});
    setClearConflictingAbsenceNumbers(false);
    setHasPendingEdits(false);
    setStaleMessage(null);
    setCompletedSummary(null);
    setPage(1);
    setStudentSearch("");
    setStudentFilter("all");
  }

  return (
    <div className="space-y-6">
      {/* Step indicator */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={step === 1 ? "default" : "secondary"}>
          1. Pilih Periode &amp; Mode
        </Badge>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
        <Badge variant={step === 2 ? "default" : "secondary"}>
          2. Pratinjau &amp; Penyesuaian
        </Badge>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
        <Badge variant={step === 3 ? "default" : "secondary"}>
          3. Selesai Diterapkan
        </Badge>
      </div>

      {step === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5" />
              Pengaturan Kenaikan &amp; Perpindahan Kelas
            </CardTitle>
            <CardDescription>
              Pilih periode asal, periode tujuan, dan jenis perpindahan untuk
              menyiapkan pratinjau penempatan seluruh siswa.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {periods.length < 2 ? (
              <Alert>
                <AlertDescription>
                  Diperlukan minimal 2 periode akademik untuk melakukan kenaikan
                  kelas atau lanjut semester.
                </AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={handleStartPreview} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="batch-from-period">Periode Asal *</Label>
                    <Select
                      value={fromPeriodId}
                      onValueChange={setFromPeriodId}
                    >
                      <SelectTrigger id="batch-from-period" className="w-full">
                        <SelectValue placeholder="Pilih periode asal" />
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

                  <div className="space-y-1.5">
                    <Label htmlFor="batch-to-period">Periode Tujuan *</Label>
                    <Select value={toPeriodId} onValueChange={setToPeriodId}>
                      <SelectTrigger id="batch-to-period" className="w-full">
                        <SelectValue placeholder="Pilih periode tujuan" />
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

                  <div className="space-y-1.5">
                    <Label htmlFor="batch-mode">Mode Perpindahan *</Label>
                    <Select
                      value={mode}
                      onValueChange={(value) =>
                        setMode(parseTransitionMode(value))
                      }
                    >
                      <SelectTrigger id="batch-mode" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="promote_to_next_year">
                          Kenaikan Tahun Ajaran
                        </SelectItem>
                        <SelectItem value="continue_semester">
                          Lanjut Semester
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="batch-effective-date">
                      Tanggal Efektif (Opsional)
                    </Label>
                    <Input
                      id="batch-effective-date"
                      type="date"
                      value={effectiveDate}
                      onChange={(e) => setEffectiveDate(e.target.value)}
                    />
                  </div>
                </div>

                {step1Error ? (
                  <p className="text-sm font-medium text-destructive">
                    {step1Error}
                  </p>
                ) : null}

                <div className="flex justify-end">
                  <Button type="submit" disabled={previewMutation.isPending}>
                    {previewMutation.isPending
                      ? "Membuat Pratinjau..."
                      : "Buat Pratinjau"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

      {step === 2 && previewData ? (
        <div className="space-y-6">
          {/* Summary counts */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Total Siswa</p>
                <p className="text-xl font-bold">{previewData.summary.total}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Naik Kelas</p>
                <p className="text-xl font-bold">
                  {previewData.summary.promoted}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Lanjut Semester</p>
                <p className="text-xl font-bold">
                  {previewData.summary.continued}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Tinggal Kelas</p>
                <p className="text-xl font-bold">
                  {previewData.summary.retained}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Pindah Kelas</p>
                <p className="text-xl font-bold">
                  {previewData.summary.transferred}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Lulus (Alumni)</p>
                <p className="text-xl font-bold">
                  {previewData.summary.graduated}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Keluar</p>
                <p className="text-xl font-bold">
                  {previewData.summary.exited}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Konflik</p>
                <p className="text-xl font-bold text-destructive">
                  {previewData.summary.conflicts}
                </p>
              </CardContent>
            </Card>
          </div>

          {staleMessage ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Pratinjau Perlu Diperbarui</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{staleMessage}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRefreshPreview}
                  disabled={previewMutation.isPending}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Perbarui Pratinjau
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {previewData.requires_lock_override ? (
            <Alert>
              <Lock className="h-4 w-4" />
              <AlertDescription>
                Salah satu periode akademik berstatus terkunci. Anda akan
                diminta mengisi alasan perubahan saat menerapkan perubahan.
              </AlertDescription>
            </Alert>
          ) : null}

          {previewData.unmapped_classes.length > 0 ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>
                Terdapat Kelas Asal yang Belum Dipetakan (
                {previewData.unmapped_classes.length})
              </AlertTitle>
              <AlertDescription>
                <p className="mb-2">
                  Pilih kelas tujuan atau ubah tindakan menjadi Luluskan pada
                  tabel pemetaan kelas di bawah ini:
                </p>
                <ul className="list-disc pl-5 text-sm">
                  {previewData.unmapped_classes.map((item) => (
                    <li key={item.class_id}>
                      {item.name}
                      {item.grade ? ` (Tingkat ${item.grade})` : ""} —{" "}
                      {item.student_count} siswa
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}

          {previewData.conflicts.length > 0 ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>
                Daftar Konflik ({previewData.conflicts.length})
              </AlertTitle>
              <AlertDescription>
                <ul className="mt-1 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
                  {previewData.conflicts.map((conflict) => (
                    <li key={`${conflict.student_id}-${conflict.type}`}>
                      <span className="font-medium">
                        {conflict.full_name ?? "-"} ({conflict.nis ?? "-"})
                      </span>
                      : {conflict.message}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}

          {/* Class mapping table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Pemetaan Kelas</CardTitle>
              <CardDescription>
                Tentukan kelas tujuan atau kelulusan untuk setiap kelas dari{" "}
                <span className="font-medium text-foreground">
                  {previewData.from_period.name}
                </span>{" "}
                ke{" "}
                <span className="font-medium text-foreground">
                  {previewData.to_period.name}
                </span>
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border">
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kelas Asal</TableHead>
                      <TableHead>Jumlah Siswa</TableHead>
                      <TableHead>Tindakan</TableHead>
                      <TableHead>Kelas Tujuan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {classMappings.map((mapping) => (
                      <TableRow key={mapping.fromClassId}>
                        <TableCell className="font-medium">
                          {mapping.fromClassName}
                          {mapping.fromGrade ? (
                            <span className="ml-2 text-xs text-muted-foreground">
                              (Tingkat {mapping.fromGrade})
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>{mapping.studentCount} siswa</TableCell>
                        <TableCell className="w-48">
                          <Select
                            value={mapping.action}
                            onValueChange={(value) =>
                              handleClassMappingChange(mapping.fromClassId, {
                                action: parseClassMappingAction(value),
                              })
                            }
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="promote">
                                Naik Kelas
                              </SelectItem>
                              <SelectItem value="continue">
                                Lanjut Semester
                              </SelectItem>
                              <SelectItem value="graduate">
                                Luluskan (Alumni)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="w-60">
                          {mapping.action === "graduate" ? (
                            <span className="text-sm text-muted-foreground">
                              Lulus (Alumni)
                            </span>
                          ) : (
                            <Select
                              value={mapping.toClassId ?? NO_CLASS_VALUE}
                              onValueChange={(value) =>
                                handleClassMappingChange(mapping.fromClassId, {
                                  toClassId:
                                    value === NO_CLASS_VALUE ? null : value,
                                })
                              }
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Pilih kelas tujuan" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NO_CLASS_VALUE}>
                                  — Belum dipetakan —
                                </SelectItem>
                                {sortedTargetClasses.map((item) => (
                                  <SelectItem key={item.id} value={item.id}>
                                    {item.name}
                                    {item.grade
                                      ? ` (Tingkat ${item.grade})`
                                      : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="clear-conflicting-absence"
                  checked={clearConflictingAbsenceNumbers}
                  onCheckedChange={(checked) => {
                    setClearConflictingAbsenceNumbers(checked === true);
                    setHasPendingEdits(true);
                  }}
                />
                <Label
                  htmlFor="clear-conflicting-absence"
                  className="text-sm font-normal"
                >
                  Kosongkan nomor absen yang bentrok
                </Label>
              </div>
            </CardContent>
          </Card>

          {/* Per-student table */}
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-lg">
                    Daftar Siswa ({previewData.items.length})
                  </CardTitle>
                  <CardDescription>
                    Sesuaikan tindakan per siswa jika ada yang tinggal kelas,
                    pindah kelas, lulus, atau keluar.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRefreshPreview}
                  disabled={previewMutation.isPending}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" />
                  {previewMutation.isPending
                    ? "Memperbarui..."
                    : "Perbarui Pratinjau"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                  <Input
                    value={studentSearch}
                    onChange={(e) => {
                      setStudentSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari NIS, nama siswa, atau kelas..."
                    className="pl-9"
                  />
                </div>
                <Select
                  value={studentFilter}
                  onValueChange={(value) => {
                    setStudentFilter(parseStudentFilterMode(value));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Siswa</SelectItem>
                    <SelectItem value="conflicts">
                      Hanya yang Bermasalah
                    </SelectItem>
                    <SelectItem value="adjusted">
                      Hanya Penyesuaian Manual
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-md border">
                <Table className="min-w-[880px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>NIS</TableHead>
                      <TableHead>Nama Siswa</TableHead>
                      <TableHead>Kelas Asal</TableHead>
                      <TableHead>Tindakan</TableHead>
                      <TableHead>Kelas Tujuan</TableHead>
                      <TableHead>No. Absen</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedItems.map((item) => {
                      const currentOverride = overridesMap[item.student_id];
                      const choice = rowChoiceFromOverride(currentOverride);
                      const needsClassSelect =
                        choice === "retain" || choice === "transfer";
                      const classOptions =
                        choice === "retain"
                          ? sameGradeClassesForItem(item)
                          : sortedTargetClasses;

                      return (
                        <TableRow key={item.student_id}>
                          <TableCell className="font-mono text-xs">
                            {item.nis ?? "-"}
                          </TableCell>
                          <TableCell className="font-medium">
                            {item.full_name ?? "-"}
                          </TableCell>
                          <TableCell>{item.from_class_name}</TableCell>
                          <TableCell className="w-52">
                            <Select
                              value={choice}
                              onValueChange={(value) =>
                                handleRowActionChange(
                                  item,
                                  parseRowActionChoice(value),
                                )
                              }
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="default">
                                  {defaultActionLabel(item.action)}
                                </SelectItem>
                                <SelectItem value="retain">
                                  Tinggal Kelas
                                </SelectItem>
                                <SelectItem value="transfer">
                                  Pindah Kelas
                                </SelectItem>
                                <SelectItem value="exit_graduated">
                                  Lulus (Alumni)
                                </SelectItem>
                                <SelectItem value="exit_archived">
                                  Keluar
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="w-52">
                            {needsClassSelect ? (
                              <Select
                                value={
                                  currentOverride?.toClassId ?? NO_CLASS_VALUE
                                }
                                onValueChange={(value) =>
                                  handleRowTargetClassChange(
                                    item.student_id,
                                    value === NO_CLASS_VALUE ? "" : value,
                                  )
                                }
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Pilih kelas" />
                                </SelectTrigger>
                                <SelectContent>
                                  {classOptions.map((c) => (
                                    <SelectItem key={c.id} value={c.id}>
                                      {c.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : choice === "exit_graduated" ? (
                              <Badge variant="secondary">Lulus (Alumni)</Badge>
                            ) : choice === "exit_archived" ? (
                              <Badge variant="outline">Keluar</Badge>
                            ) : (
                              <span>{item.to_class_name ?? "-"}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <span>{item.resolved_absence_number ?? "-"}</span>
                              {item.absence_number_cleared ? (
                                <Badge variant="outline" className="text-xs">
                                  Dikosongkan
                                </Badge>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            {item.conflict ? (
                              <Badge variant="destructive">
                                {item.conflict.message}
                              </Badge>
                            ) : (
                              <Badge variant="success">Siap</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Menampilkan{" "}
                  {filteredItems.length === 0
                    ? 0
                    : (safePage - 1) * PAGE_SIZE + 1}
                  –{Math.min(safePage * PAGE_SIZE, filteredItems.length)} dari{" "}
                  {filteredItems.length} siswa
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

              {hasPendingEdits ? (
                <Alert>
                  <RefreshCw className="h-4 w-4" />
                  <AlertDescription>
                    Anda melakukan penyesuaian pada pemetaan atau siswa. Klik{" "}
                    <span className="font-semibold">Perbarui Pratinjau</span>{" "}
                    terlebih dahulu sebelum menerapkan agar ringkasan dan
                    validasi konflik sesuai dengan perubahan terbaru.
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                >
                  Kembali
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRefreshPreview}
                    disabled={previewMutation.isPending}
                  >
                    <RefreshCw className="mr-1.5 h-4 w-4" />
                    Perbarui Pratinjau
                  </Button>
                  <Button
                    type="button"
                    variant="success"
                    disabled={
                      hasPendingEdits ||
                      previewData.summary.conflicts > 0 ||
                      previewData.unmapped_classes.length > 0 ||
                      previewMutation.isPending ||
                      commitMutation.isPending
                    }
                    onClick={openConfirmDialog}
                  >
                    Terapkan Perubahan
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {step === 3 && completedSummary ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              Kenaikan &amp; Perpindahan Kelas Selesai
            </CardTitle>
            <CardDescription>
              Perubahan penempatan siswa telah berhasil disimpan ke sistem
              akademik.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Total Diproses</p>
                <p className="text-xl font-bold">{completedSummary.total}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Naik / Lanjut</p>
                <p className="text-xl font-bold">
                  {completedSummary.promoted + completedSummary.continued}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">
                  Tinggal / Pindah
                </p>
                <p className="text-xl font-bold">
                  {completedSummary.retained + completedSummary.transferred}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Lulus / Keluar</p>
                <p className="text-xl font-bold">
                  {completedSummary.graduated + completedSummary.exited}
                </p>
              </div>
            </div>

            <Button type="button" onClick={resetWizard}>
              Mulai Proses Baru
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 3 Confirmation AlertDialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Konfirmasi Penerapan Kenaikan &amp; Perpindahan Kelas
            </AlertDialogTitle>
            <AlertDialogDescription>
              Perubahan akan diterapkan dari{" "}
              <span className="font-semibold text-foreground">
                {previewData?.from_period.name}
              </span>{" "}
              ke{" "}
              <span className="font-semibold text-foreground">
                {previewData?.to_period.name}
              </span>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>

          {previewData ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-3">
                <div>Total Siswa: {previewData.summary.total}</div>
                <div>
                  Naik / Lanjut:{" "}
                  {previewData.summary.promoted + previewData.summary.continued}
                </div>
                <div>Tinggal Kelas: {previewData.summary.retained}</div>
                <div>Pindah Kelas: {previewData.summary.transferred}</div>
                <div>Lulus (Alumni): {previewData.summary.graduated}</div>
                <div>Keluar: {previewData.summary.exited}</div>
              </div>

              {previewData.requires_lock_override ? (
                <div className="space-y-2">
                  <Label htmlFor="batch-confirm-reason">
                    Alasan Perubahan (Periode Terkunci) *
                  </Label>
                  <Textarea
                    id="batch-confirm-reason"
                    value={confirmReason}
                    onChange={(e) => {
                      setConfirmReason(e.target.value);
                      if (confirmReasonError) setConfirmReasonError(null);
                    }}
                    placeholder="Tuliskan alasan perubahan pada periode terkunci (minimal 3 karakter)..."
                    maxLength={MAX_REASON_LENGTH}
                    rows={3}
                  />
                  {confirmReasonError ? (
                    <p className="text-xs font-medium text-destructive">
                      {confirmReasonError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={commitMutation.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={
                commitMutation.isPending ||
                (Boolean(previewData?.requires_lock_override) &&
                  confirmReason.trim().length < MIN_REASON_LENGTH)
              }
              onClick={(e) => {
                e.preventDefault();
                handleCommit();
              }}
            >
              {commitMutation.isPending ? "Menerapkan..." : "Terapkan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
