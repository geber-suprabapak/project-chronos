"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, GraduationCap, Search } from "lucide-react";
import { api } from "~/trpc/react";
import type { AstraAcademicPeriod } from "~/lib/astra/academic-types";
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
  formatDateId,
  PAGE_SIZE,
  studentRowKey,
} from "~/components/akademik/academic-utils";

interface AlumniTabProps {
  periods: readonly AstraAcademicPeriod[];
}

const ALL_PERIODS = "__all__";

export function AlumniTab({ periods }: AlumniTabProps) {
  const [selectedPeriod, setSelectedPeriod] = useState(ALL_PERIODS);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const alumniQuery = api.academic.listEnrollments.useQuery({
    status: "graduated",
    academicPeriodId:
      selectedPeriod === ALL_PERIODS ? undefined : selectedPeriod,
  });

  const periodNameById = useMemo(
    () => new Map(periods.map((p) => [p.id, p.name])),
    [periods],
  );

  const filteredAlumni = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const rows = alumniQuery.data ?? [];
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
  }, [alumniQuery.data, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredAlumni.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedAlumni = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAlumni.slice(start, start + PAGE_SIZE);
  }, [filteredAlumni, safePage]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <GraduationCap className="h-5 w-5" />
          Daftar Alumni
        </CardTitle>
        <CardDescription>
          Siswa yang telah dinyatakan lulus pada periode akademik terkait.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full space-y-1.5 sm:w-72">
            <Label htmlFor="alumni-period-filter">Periode Akademik</Label>
            <Select
              value={selectedPeriod}
              onValueChange={(value) => {
                setSelectedPeriod(value);
                setPage(1);
              }}
            >
              <SelectTrigger id="alumni-period-filter" className="w-full">
                <SelectValue placeholder="Semua periode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_PERIODS}>Semua Periode</SelectItem>
                {periods.map((period) => (
                  <SelectItem key={period.id} value={period.id}>
                    {period.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative flex-1">
            <Label htmlFor="alumni-search" className="sr-only">
              Cari alumni
            </Label>
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <Input
              id="alumni-search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari NIS, nama siswa, atau kelas terakhir..."
              className="pl-9"
            />
          </div>
        </div>

        {alumniQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : alumniQuery.error ? (
          <Alert variant="destructive">
            <AlertDescription className="flex items-center justify-between gap-4">
              <span>{alumniQuery.error.message}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void alumniQuery.refetch()}
              >
                Coba Lagi
              </Button>
            </AlertDescription>
          </Alert>
        ) : pagedAlumni.length === 0 ? (
          <Alert>
            <AlertDescription>
              {searchQuery.trim()
                ? "Tidak ada data alumni yang sesuai dengan pencarian."
                : "Belum ada data alumni pada filter yang dipilih."}
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="rounded-md border">
              <Table className="min-w-[640px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>NIS</TableHead>
                    <TableHead>Nama Siswa</TableHead>
                    <TableHead>Periode Lulus</TableHead>
                    <TableHead>Kelas Terakhir</TableHead>
                    <TableHead>Tanggal Efektif</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedAlumni.map((row) => (
                    <TableRow key={`${row.id}-${studentRowKey(row)}`}>
                      <TableCell className="font-mono text-xs">
                        {row.nis ?? "-"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {row.student_name ?? "-"}
                      </TableCell>
                      <TableCell>
                        {row.period_name ??
                          periodNameById.get(row.academic_period_id) ??
                          "-"}
                      </TableCell>
                      <TableCell>{row.class_name ?? "-"}</TableCell>
                      <TableCell>
                        {formatDateId(
                          row.effective_end_date ?? row.effective_start_date,
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="success">Lulus</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>
                Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredAlumni.length)} dari{" "}
                {filteredAlumni.length} alumni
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
  );
}
