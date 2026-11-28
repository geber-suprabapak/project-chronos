// import { postRouter } from "~/server/api/routers/post";
import { absencesRouter } from "~/server/api/routers/absences";
import { perizinanRouter } from "~/server/api/routers/perizinan";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";
import { userProfilesRouter } from "~/server/api/routers/user-profiles";
import { biodataSiswaRouter } from "~/server/api/routers/biodata-siswa";
import { locationRouter } from "~/server/api/routers/configuration";
import { jadwalRouter } from "~/server/api/routers/jadwal";
import { rosterImportRouter } from "~/server/api/routers/roster-import";
import { monthlyAttendanceRouter } from "~/server/api/routers/monthly-attendance";
import { academicRouter } from "~/server/api/routers/academic";
import { calendarRouter } from "~/server/api/routers/calendar";
import { auditLogsRouter } from "~/server/api/routers/audit-logs";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  // post: postRouter,
  absences: absencesRouter,
  perizinan: perizinanRouter,
  userProfiles: userProfilesRouter,
  biodataSiswa: biodataSiswaRouter,
  location: locationRouter,
  jadwal: jadwalRouter,
  rosterImport: rosterImportRouter,
  monthlyAttendance: monthlyAttendanceRouter,
  academic: academicRouter,
  calendar: calendarRouter,
  auditLogs: auditLogsRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
