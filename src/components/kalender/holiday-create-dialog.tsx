"use client";

import { useState } from "react";
import { Button } from "~/components/ui/button";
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
import {
  MAX_RANGE_DAYS,
  validateDraft,
  type HolidayDraft,
} from "~/components/kalender/calendar-utils";

export interface PeriodOption {
  id: string;
  name: string;
  isActive: boolean;
}

const SCHOOL_WIDE = "__seluruh__";

interface HolidayCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periods: readonly PeriodOption[];
  isPending: boolean;
  onSubmit: (draft: HolidayDraft) => void;
}

export function HolidayCreateDialog({
  open,
  onOpenChange,
  periods,
  isPending,
  onSubmit,
}: HolidayCreateDialogProps) {
  const [mode, setMode] = useState<"single" | "range">("single");
  const [date, setDate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [scope, setScope] = useState(SCHOOL_WIDE);
  const [touched, setTouched] = useState(false);

  const periodId = scope === SCHOOL_WIDE ? null : scope;
  const draft: HolidayDraft =
    mode === "single"
      ? { mode, periodId, date, reason }
      : { mode, periodId, startDate, endDate, reason };
  const error = touched ? validateDraft(draft) : null;

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTouched(false);
    }
    onOpenChange(next);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (validateDraft(draft) !== null) return;
    onSubmit({ ...draft, reason: reason.trim() });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Tambah Hari Libur</DialogTitle>
            <DialogDescription>
              Tanggal yang ditandai libur tidak dapat dipakai untuk absensi.
            </DialogDescription>
          </DialogHeader>

          <div className="flex gap-2" role="group" aria-label="Jenis libur">
            <Button
              type="button"
              variant={mode === "single" ? "default" : "outline"}
              aria-pressed={mode === "single"}
              onClick={() => setMode("single")}
            >
              Satu Hari
            </Button>
            <Button
              type="button"
              variant={mode === "range" ? "default" : "outline"}
              aria-pressed={mode === "range"}
              onClick={() => setMode("range")}
            >
              Rentang Tanggal
            </Button>
          </div>

          {mode === "single" ? (
            <div className="space-y-2">
              <Label htmlFor="libur-tanggal">Tanggal</Label>
              <Input
                id="libur-tanggal"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="libur-mulai">Tanggal Mulai</Label>
                <Input
                  id="libur-mulai"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="libur-selesai">Tanggal Selesai</Label>
                <Input
                  id="libur-selesai"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <p className="text-muted-foreground text-xs sm:col-span-2">
                Maksimal {MAX_RANGE_DAYS} hari dalam satu kali input.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="libur-keterangan">Keterangan</Label>
            <Input
              id="libur-keterangan"
              value={reason}
              maxLength={255}
              placeholder="Contoh: Libur Kemerdekaan"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="libur-cakupan">Berlaku untuk</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger id="libur-cakupan" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SCHOOL_WIDE}>Seluruh periode</SelectItem>
                {periods.map((period) => (
                  <SelectItem key={period.id} value={period.id}>
                    {period.name}
                    {period.isActive ? " (Aktif)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
