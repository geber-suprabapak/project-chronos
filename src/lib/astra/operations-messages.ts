import { z } from "zod";
import type { AstraErrorDetails } from "./client.ts";

const REASON_MESSAGES = new Map<string, string>([
  [
    "PERIOD_LOCKED",
    "Periode akademik ini terkunci. Isi alasan perubahan untuk melanjutkan.",
  ],
  ["PERIOD_ALREADY_LOCKED", "Periode akademik ini sudah terkunci."],
  ["PERIOD_NOT_LOCKED", "Periode akademik ini tidak sedang terkunci."],
  [
    "PERIOD_NOT_READY_FOR_ACTIVATION",
    "Periode belum siap diaktifkan. Pastikan sudah ada siswa yang ditempatkan di kelas dan jadwal aktif.",
  ],
  [
    "CANNOT_DEACTIVATE_ACTIVE_PERIOD",
    "Periode aktif tidak dapat dinonaktifkan. Aktifkan periode lain terlebih dahulu.",
  ],
  [
    "CLASS_IN_USE",
    "Kelas masih dipakai oleh siswa, jadwal, atau lokasi sehingga tidak dapat dihapus.",
  ],
  [
    "ABSENCE_NUMBER_CONFLICT",
    "Nomor absen sudah dipakai siswa lain di kelas tujuan.",
  ],
  [
    "STALE_PREVIEW",
    "Data kelas berubah sejak pratinjau dibuat. Perbarui pratinjau lalu coba lagi.",
  ],
  [
    "BATCH_TRANSITION_CONFLICT",
    "Terdapat konflik pada proses kenaikan kelas. Periksa kembali pratinjau.",
  ],
  [
    "CALENDAR_CONFLICT",
    "Rentang tanggal sudah memiliki data absensi atau izin yang disetujui.",
  ],
  [
    "CALENDAR_DUPLICATE_DATE",
    "Sudah ada hari libur pada salah satu tanggal ini.",
  ],
]);

const STATUS_MESSAGES = new Map<number, string>([
  [403, "Anda tidak memiliki izin untuk tindakan ini."],
  [404, "Data yang diminta tidak ditemukan."],
  [409, "Perubahan bertentangan dengan data yang sudah ada."],
  [422, "Data yang dikirim belum valid. Periksa kembali isian Anda."],
  [429, "Layanan sedang sibuk. Coba lagi beberapa saat."],
  [503, "Layanan akademik sedang tidak tersedia. Coba lagi beberapa saat."],
  [504, "Layanan akademik tidak merespons. Coba lagi beberapa saat."],
]);

const reasonDetailsSchema = z.object({
  reason_code: z.string(),
});

export const FALLBACK_OPERATION_MESSAGE =
  "Permintaan tidak dapat diproses. Coba lagi beberapa saat.";

export function astraReasonCode(details: AstraErrorDetails): string | null {
  const parsed = reasonDetailsSchema.safeParse(details);
  return parsed.success ? parsed.data.reason_code : null;
}

export function describeOperationFailure(
  status: number | undefined,
  details: AstraErrorDetails,
): string {
  const reason = astraReasonCode(details);
  const reasonMessage = reason ? REASON_MESSAGES.get(reason) : undefined;
  if (reasonMessage) return reasonMessage;
  if (status !== undefined) {
    const statusMessage = STATUS_MESSAGES.get(status);
    if (statusMessage) return statusMessage;
  }
  return FALLBACK_OPERATION_MESSAGE;
}

export function isLockedPeriodConflict(details: AstraErrorDetails): boolean {
  return astraReasonCode(details) === "PERIOD_LOCKED";
}

export function isCalendarConflict(details: AstraErrorDetails): boolean {
  return astraReasonCode(details) === "CALENDAR_CONFLICT";
}
