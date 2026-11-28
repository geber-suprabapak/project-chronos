"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import {
  MAX_REASON_LENGTH,
  MIN_REASON_LENGTH,
  type ReasonDialogRequest,
} from "~/components/akademik/academic-utils";

interface ReasonDialogProps {
  request: ReasonDialogRequest | null;
  onClose: () => void;
}

export function ReasonDialog({ request, onClose }: ReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (request) {
      setReason("");
      setErrorMessage(null);
      setSubmitting(false);
    }
  }, [request]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!request || submitting) return;

    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON_LENGTH) {
      setErrorMessage(
        `Alasan perubahan minimal ${MIN_REASON_LENGTH} karakter.`,
      );
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);
    try {
      await request.onConfirm(trimmed);
      onClose();
    } catch {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={Boolean(request)}
      onOpenChange={(open) => {
        if (!open && !submitting) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-600" />
            {request?.title ?? "Alasan Perubahan"}
          </DialogTitle>
          <DialogDescription>{request?.description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="academic-reason-input">Alasan Perubahan *</Label>
            <Textarea
              id="academic-reason-input"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Tuliskan alasan perubahan pada periode ini (minimal 3 karakter)..."
              maxLength={MAX_REASON_LENGTH}
              rows={3}
              disabled={submitting}
              autoFocus
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {errorMessage ? (
                  <span className="text-destructive font-medium">
                    {errorMessage}
                  </span>
                ) : (
                  `Minimal ${MIN_REASON_LENGTH} karakter`
                )}
              </span>
              <span>
                {reason.trim().length}/{MAX_REASON_LENGTH}
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant={request?.confirmVariant ?? "default"}
              disabled={submitting || reason.trim().length < MIN_REASON_LENGTH}
            >
              {submitting
                ? "Memproses..."
                : (request?.confirmLabel ?? "Lanjutkan")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
