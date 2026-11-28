"use client";

import { useMemo, useState, useEffect } from "react";
import { api } from "~/trpc/react";
import {
  PER_CLASS_STATUS_OPTIONS,
  resolvePerClassStatusRows,
  perClassStudentKey,
  filterPerClassStatusRows,
  type PerClassAttendanceStatus,
} from "~/lib/attendance-status";
import { schoolDate } from "~/lib/date-utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Card } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { DownloadPdfButton } from "~/components/download-pdf-button";
import { DownloadExcelButton } from "~/components/download-excel-button";
import { RotateCcw } from "lucide-react";

// Canonical per-class status presentation: every status keeps its own badge.
const STATUS_BADGE_CLASS = {
  Hadir: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  Terlambat:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  Sakit: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  Izin: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  "Belum Presensi": "bg-muted text-muted-foreground",
} satisfies Record<PerClassAttendanceStatus, string>;

export default function AbsensiPerKelasPage() {
  // Filter states
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [date, setDate] = useState<string>(""); // YYYY-MM-DD
  const [status, setStatus] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>(""); // For instant client-side filtering (Nama/NIS)
  const [page, setPage] = useState<number>(1);

  const limit = 50;

  // Get current user's profile to detect their class (for Wali Kelas)
  const { data: currentUser, isLoading: userLoading } =
    api.userProfiles.getMe.useQuery();

  // Get unique class names for dropdown
  const { data: classNames, isLoading: classNamesLoading } =
    api.userProfiles.getUniqueClassNames.useQuery();

  // Auto-set class filter based on logged-in user's className (Wali Kelas)
  useEffect(() => {
    if (currentUser?.className && !selectedClass) {
      // Check if user role is "wali_kelas" or "guru" - auto-fill their class
      if (currentUser.role === "wali_kelas" || currentUser.role === "guru") {
        setSelectedClass(currentUser.className);
        // Also set date to today (same logic as handleClassChange)
        setDate(schoolDate());
      }
    }
  }, [currentUser, selectedClass]);

  // Fetch attendance summary for selected date.
  // Endpoint ini sudah menghitung semua siswa di kelas + status hadir/izin/tidak hadir.
  const {
    data: attendanceSummary,
    isLoading: summaryLoading,
    error: summaryError,
  } = api.absences.getClassAttendanceSummary.useQuery(
    {
      className: selectedClass,
      date,
    },
    {
      enabled: !!selectedClass && !!date,
    },
  );

  const rows = useMemo(() => {
    if (!attendanceSummary) return [];

    // Canonical buckets stay distinct: Terlambat and Sakit keep their own
    // label instead of collapsing into Hadir or Izin.
    return resolvePerClassStatusRows(attendanceSummary.details).map((row) => ({
      ...row,
      className: selectedClass,
      date,
    }));
  }, [attendanceSummary, date, selectedClass]);

  const filteredRows = useMemo(() => {
    return filterPerClassStatusRows(rows, status, searchQuery);
  }, [rows, searchQuery, status]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * limit;
    const end = start + limit;
    return filteredRows.slice(start, end);
  }, [filteredRows, limit, page]);

  const hasMore = page * limit < filteredRows.length;
  const loading = userLoading || classNamesLoading || summaryLoading;

  // Reset page when filters change
  const handleClassChange = (value: string) => {
    const newClass = value === "all" ? "" : value;
    setSelectedClass(newClass);
    setPage(1);
    setSearchQuery("");

    // Auto-set tanggal hari ini ketika kelas dipilih
    if (newClass && !date) {
      setDate(schoolDate());
    }
  };

  const handleDateChange = (value: string) => {
    setDate(value);
    setPage(1);
  };

  const handleStatusChange = (value: string) => {
    setStatus(value === "all" ? "" : value);
    setPage(1);
  };

  const exportParams = new URLSearchParams({ className: selectedClass, date });
  if (status) exportParams.set("status", status);
  if (searchQuery.trim()) exportParams.set("query", searchQuery.trim());
  const exportUrl = `/api/export/class-attendance?${exportParams.toString()}`;
  const pdfParams = new URLSearchParams(exportParams);
  pdfParams.set("format", "pdf");
  const pdfExportUrl = `/api/export/class-attendance?${pdfParams.toString()}`;

  return (
    <div className="flex flex-1 flex-col gap-3 p-2 sm:p-3 md:p-4">
      <div className="mb-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
            Absensi Per Kelas
          </h1>
          <p className="text-muted-foreground text-sm">
            Lihat data absensi berdasarkan kelas
            {currentUser?.role === "wali_kelas" && currentUser.className && (
              <span className="ml-1 font-medium text-primary">
                (Wali Kelas {currentUser.className})
              </span>
            )}
          </p>
        </div>
        <div className="flex w-full flex-row justify-start gap-2 sm:w-auto sm:justify-end">
          <DownloadExcelButton
            href={exportUrl}
            filename={`absensi-${selectedClass ? selectedClass : "semua"}${date ? `-${date}` : ""}.xlsx`}
            disabled={
              loading === true || !selectedClass || filteredRows.length === 0
            }
          />
          <DownloadPdfButton
            href={pdfExportUrl}
            filename={`absensi-${selectedClass ? selectedClass : "semua"}${date ? `-${date}` : ""}.pdf`}
            title={`Data Absensi Kelas ${selectedClass ?? ""}${date ? ` (${date})` : ""}`}
            disabled={
              loading === true || !selectedClass || filteredRows.length === 0
            }
          />
        </div>
      </div>

      <Card className="overflow-hidden p-2 sm:p-3">
        {/* Filter Controls */}
        <div className="mb-3">
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-[1fr_1fr_1fr_1fr_auto]">
            {/* Instant Search (Nama/NIS) - Client-side */}
            <div className="w-full">
              <Input
                id="filter-search"
                placeholder="Cari nama atau NIS"
                aria-label="Cari nama atau NIS siswa"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-full"
              />
            </div>

            {/* Status Filter */}
            <div className="w-full">
              <Select
                value={status || "all"}
                onValueChange={handleStatusChange}
              >
                <SelectTrigger
                  id="filter-status"
                  aria-label="Filter status absensi"
                  className="h-9 w-full"
                >
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Status</SelectItem>
                  {PER_CLASS_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Single Date Filter */}
            <div className="w-full">
              <Input
                id="filter-date"
                type="date"
                aria-label="Filter tanggal absensi"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="h-9 w-full"
              />
            </div>

            {/* Class Filter */}
            <div className="w-full">
              <Select
                value={selectedClass || "all"}
                onValueChange={handleClassChange}
                disabled={classNamesLoading}
              >
                <SelectTrigger
                  id="filter-class"
                  aria-label="Filter kelas"
                  className="h-9 w-full"
                >
                  <SelectValue placeholder="Kelas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Kelas</SelectItem>
                  {(classNames ?? []).map((cn) => (
                    <SelectItem key={cn} value={cn!}>
                      {cn}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(date || status || searchQuery) && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => {
                  setDate("");
                  setStatus("");
                  setSearchQuery("");
                  setPage(1);
                }}
                aria-label="Reset filter"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Content */}
        {!selectedClass ? (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-lg">Silakan pilih kelas terlebih dahulu</p>
            <p className="text-sm mt-1">
              Pilih kelas dari dropdown di atas untuk melihat data absensi
            </p>
          </div>
        ) : !date ? (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-lg">Silakan pilih tanggal terlebih dahulu</p>
            <p className="text-sm mt-1">
              Tanggal diperlukan untuk menampilkan data absensi kelas ini
            </p>
          </div>
        ) : loading ? (
          <div
            className="space-y-2"
            role="status"
            aria-label="Memuat absensi per kelas"
          >
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : summaryError ? (
          <div className="text-destructive" role="alert">
            {summaryError?.message ?? "Terjadi kesalahan saat memuat data."}
          </div>
        ) : (
          <>
            {attendanceSummary?.isHoliday && (
              <div
                role="status"
                className="mb-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300"
              >
                Hari libur
                {attendanceSummary.holidayReason
                  ? `: ${attendanceSummary.holidayReason}`
                  : ""}
                . Siswa yang tidak melakukan presensi tidak dihitung tidak
                hadir.
              </div>
            )}
            {/* Loading summary */}
            {summaryLoading && (
              <div className="mb-4 space-y-2">
                <Skeleton className="h-5 w-48" />
                <div className="grid grid-cols-3 gap-3">
                  <Skeleton className="h-16" />
                  <Skeleton className="h-16" />
                  <Skeleton className="h-16" />
                </div>
              </div>
            )}

            <div className="mb-3 w-full max-w-[calc(100vw-2rem)] overflow-x-auto sm:max-w-[calc(100vw-4rem)] md:max-w-[calc(100vw-12rem)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>No</TableHead>
                    <TableHead>Nama</TableHead>
                    <TableHead>NIS</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead>
                      <div className="flex items-center justify-between gap-2">
                        <span>Status</span>
                        {date && attendanceSummary && (
                          <span className="font-serif text-[12px] font-semibold tracking-tight">
                            <span className="text-green-600">
                              H:
                              {rows.filter((r) => r.status === "Hadir").length}
                            </span>
                            <span className="text-amber-600">
                              {" | T:"}
                              {
                                rows.filter((r) => r.status === "Terlambat")
                                  .length
                              }
                            </span>
                            <span className="text-red-600">
                              {" | S:"}
                              {rows.filter((r) => r.status === "Sakit").length}
                            </span>
                            <span className="text-blue-600">
                              {" | I:"}
                              {rows.filter((r) => r.status === "Izin").length}
                            </span>
                            <span className="text-muted-foreground">
                              {" | BP:"}
                              {
                                rows.filter(
                                  (r) => r.status === "Belum Presensi",
                                ).length
                              }
                            </span>
                          </span>
                        )}
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedRows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="text-center py-8 text-muted-foreground"
                      >
                        {searchQuery
                          ? `Tidak ada data yang cocok dengan "${searchQuery}"`
                          : "Tidak ada data siswa untuk filter ini"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedRows.map((row) => (
                      <TableRow key={perClassStudentKey(row)}>
                        <TableCell className="font-mono">
                          {row.absenceNumber ?? "-"}
                        </TableCell>
                        <TableCell>{row.fullName ?? "-"}</TableCell>
                        <TableCell>{row.nis ?? "-"}</TableCell>
                        <TableCell>{row.className || "-"}</TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                              STATUS_BADGE_CLASS[row.status]
                            }`}
                          >
                            {row.status}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="hidden">
              <Table id="absensi-perkelas-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>No</TableHead>
                    <TableHead>Nama</TableHead>
                    <TableHead>NIS</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row) => (
                    <TableRow key={`${perClassStudentKey(row)}-pdf`}>
                      <TableCell>{row.absenceNumber ?? "-"}</TableCell>
                      <TableCell>{row.fullName ?? "-"}</TableCell>
                      <TableCell>{row.nis ?? "-"}</TableCell>
                      <TableCell>{row.className || "-"}</TableCell>
                      <TableCell>{row.status}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="mt-2 flex items-center justify-between text-sm text-muted-foreground">
              <span>
                Menampilkan {pagedRows.length} dari {filteredRows.length} data
                siswa
                {searchQuery && ` (filter: "${searchQuery}")`}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!hasMore}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
