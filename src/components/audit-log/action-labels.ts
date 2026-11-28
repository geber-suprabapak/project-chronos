const ACTION_LABELS = {
  lock_academic_period: "Kunci Periode Akademik",
  unlock_academic_period: "Buka Kunci Periode",
  create_academic_period: "Tambah Periode Akademik",
  update_academic_period: "Ubah Periode Akademik",
  set_active_academic_period: "Aktifkan Periode Akademik",
  batch_transition_enrollments: "Kenaikan/Perpindahan Kelas Massal",
  enroll_student: "Tempatkan Siswa ke Kelas",
  promote_student_enrollment: "Naikkan Kelas Siswa",
  transfer_student_enrollment: "Pindahkan Kelas Siswa",
  exit_student_enrollment: "Keluarkan Siswa dari Kelas",
  create_class: "Tambah Kelas",
  update_class: "Ubah Kelas",
  delete_class: "Hapus Kelas",
  create_calendar_exception: "Tambah Hari Libur",
  create_calendar_exception_range: "Tambah Rentang Libur",
  update_calendar_exception: "Ubah Hari Libur",
  delete_calendar_exception: "Hapus Hari Libur",
  delete_calendar_exception_group: "Hapus Kelompok Libur",
  approve_leave_request: "Setujui Perizinan",
  reject_leave_request: "Tolak Perizinan",
  reopen_leave_request: "Buka Kembali Perizinan",
  force_finish_leave_request: "Akhiri Perizinan Paksa",
  create_admin_leave_request: "Buat Perizinan oleh Admin",
  delete_leave_request: "Hapus Perizinan",
  create_manual_attendance: "Absensi Manual",
  delete_attendance: "Hapus Absensi",
  check_in: "Absen Masuk",
  check_out: "Absen Pulang",
  create_location: "Tambah Lokasi",
  update_location: "Ubah Lokasi",
  delete_location: "Hapus Lokasi",
  create_schedule: "Tambah Jadwal",
  update_schedule: "Ubah Jadwal",
  delete_schedule: "Hapus Jadwal",
  create_staff: "Tambah Staf",
  update_staff: "Ubah Staf",
  create_school_admin: "Tambah Admin Sekolah",
  create_role: "Tambah Peran",
  update_role: "Ubah Peran",
  create_permission: "Tambah Hak Akses",
  approve_student: "Setujui Pendaftaran Siswa",
  reject_student: "Tolak Pendaftaran Siswa",
  disable_student: "Nonaktifkan Siswa",
  correct_student_email: "Perbaiki Email Siswa",
  student_signup: "Pendaftaran Siswa",
  password_change: "Ganti Kata Sandi",
  student_password_reset: "Reset Kata Sandi Siswa",
  request_staff_password_reset: "Permintaan Reset Kata Sandi Staf",
  generate_reset_code: "Buat Kode Reset",
  reset_student_face_enrollment: "Reset Data Wajah Siswa",
  stage_roster: "Siapkan Impor Daftar Siswa",
  accept_roster: "Terima Impor Daftar Siswa",
  open_signup: "Buka Pendaftaran",
  bootstrap_school: "Penyiapan Awal Sekolah",
  enqueue_notification: "Antrekan Notifikasi",
  retry_notification: "Kirim Ulang Notifikasi",
  delete_notification: "Hapus Notifikasi",
  backup: "Pencadangan Data",
} as const satisfies Record<string, string>;

const ENTITY_LABELS = {
  academic_period: "Periode Akademik",
  class: "Kelas",
  class_enrollment: "Penempatan Siswa",
  calendar_exception: "Hari Libur",
  leave_request: "Perizinan",
  attendance: "Absensi",
  location: "Lokasi",
  schedule: "Jadwal",
  role: "Peran",
  permission: "Hak Akses",
  profile: "Profil",
  school: "Sekolah",
  notification: "Notifikasi",
  backup: "Cadangan Data",
  face_enrollment: "Data Wajah",
  password_reset_code: "Kode Reset Kata Sandi",
  roster_report: "Laporan Impor Siswa",
  adiwiyata_report: "Laporan Adiwiyata",
} as const satisfies Record<string, string>;

const ACTION_MAP: ReadonlyMap<string, string> = new Map(
  Object.entries(ACTION_LABELS),
);
const ENTITY_MAP: ReadonlyMap<string, string> = new Map(
  Object.entries(ENTITY_LABELS),
);

export function actionLabel(code: string): string | null {
  return ACTION_MAP.get(code) ?? null;
}

export function entityTypeLabel(code: string): string | null {
  return ENTITY_MAP.get(code) ?? null;
}

export const AUDIT_ACTION_OPTIONS: readonly { value: string; label: string }[] =
  Object.entries(ACTION_LABELS)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "id"));

export const AUDIT_ENTITY_OPTIONS: readonly { value: string; label: string }[] =
  Object.entries(ENTITY_LABELS)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "id"));
