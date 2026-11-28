"use client";

import { useState } from "react";
import { Button } from "~/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import {
  MIN_OVERRIDE_REASON,
  describeConflict,
  type CalendarConflict,
} from "~/components/kalender/calendar-utils";

interface HolidayConflictDialogProps {
  conflict: CalendarConflict;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function HolidayConflictDialog({
  conflict,
  isPending,
  onCancel,
  onConfirm,
}: HolidayConflictDialogProps) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const tooShort = trimmed.length < MIN_OVERRIDE_REASON;

  return (
    <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tanggal Sudah Memiliki Data</AlertDialogTitle>
          <AlertDialogDescription>
            {describeConflict(conflict)} Jika dilanjutkan, perubahan ini akan
            dicatat dalam catatan audit beserta alasannya.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="libur-alasan">Alasan Perubahan</Label>
          <Textarea
            id="libur-alasan"
            value={reason}
            maxLength={500}
            placeholder="Jelaskan alasan tetap menetapkan tanggal ini sebagai libur"
            onChange={(e) => setReason(e.target.value)}
          />
          {reason.length > 0 && tooShort ? (
            <p role="alert" className="text-destructive text-sm">
              Alasan minimal {MIN_OVERRIDE_REASON} karakter.
            </p>
          ) : null}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Batal</AlertDialogCancel>
          <Button
            type="button"
            disabled={tooShort || isPending}
            onClick={() => onConfirm(trimmed)}
          >
            {isPending ? "Menyimpan..." : "Lanjutkan"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
