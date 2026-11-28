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

interface HolidayEditDialogProps {
  holiday: { id: string; date: string; reason: string };
  isPending: boolean;
  onClose: () => void;
  onSubmit: (input: { id: string; date: string; reason: string }) => void;
}

export function HolidayEditDialog({
  holiday,
  isPending,
  onClose,
  onSubmit,
}: HolidayEditDialogProps) {
  const [date, setDate] = useState(holiday.date);
  const [reason, setReason] = useState(holiday.reason);
  const trimmed = reason.trim();
  const invalid = date === "" || trimmed.length === 0;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (invalid) return;
    onSubmit({ id: holiday.id, date, reason: trimmed });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Ubah Hari Libur</DialogTitle>
            <DialogDescription>
              Perbarui tanggal atau keterangan hari libur ini.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="ubah-libur-tanggal">Tanggal</Label>
            <Input
              id="ubah-libur-tanggal"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ubah-libur-keterangan">Keterangan</Label>
            <Input
              id="ubah-libur-keterangan"
              value={reason}
              maxLength={255}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={isPending || invalid}>
              {isPending ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
