"use client";

import { useState } from "react";
import { GraduationCap } from "lucide-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "~/components/akademik/tabs";
import type { ReasonDialogRequest } from "~/components/akademik/academic-utils";
import { ReasonDialog } from "~/components/akademik/reason-dialog";
import { PeriodsTab } from "~/components/akademik/periods-tab";
import { ClassesTab } from "~/components/akademik/classes-tab";
import { PlacementTab } from "~/components/akademik/placement-tab";
import { BatchTransitionTab } from "~/components/akademik/batch-transition-tab";
import { AlumniTab } from "~/components/akademik/alumni-tab";

export default function AkademikPage() {
  const [activeTab, setActiveTab] = useState("periods");
  const [reasonRequest, setReasonRequest] =
    useState<ReasonDialogRequest | null>(null);

  const periodsQuery = api.academic.listPeriods.useQuery();

  if (periodsQuery.isLoading) {
    return (
      <div
        className="container mx-auto max-w-7xl space-y-6 p-6"
        role="status"
        aria-label="Memuat konfigurasi akademik"
      >
        <div className="space-y-2">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-96" />
        </div>
        <Skeleton className="h-11 w-full max-w-2xl" />
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-4 w-80" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (periodsQuery.error) {
    return (
      <div className="container mx-auto p-6">
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <CardTitle>Konfigurasi akademik tidak tersedia</CardTitle>
            <CardDescription role="alert">
              {periodsQuery.error.message}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              onClick={() => {
                void periodsQuery.refetch();
              }}
            >
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const periods = periodsQuery.data ?? [];

  return (
    <div className="container mx-auto max-w-7xl space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="flex items-center gap-3 text-3xl font-bold">
          <span className="rounded-lg bg-primary/10 p-2">
            <GraduationCap className="h-7 w-7 text-primary" />
          </span>
          Konfigurasi Akademik
        </h1>
        <p className="text-muted-foreground">
          Kelola periode akademik, daftar kelas, penempatan siswa, kenaikan
          &amp; perpindahan kelas, serta data alumni.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="periods">Periode Akademik</TabsTrigger>
          <TabsTrigger value="classes">Kelas</TabsTrigger>
          <TabsTrigger value="placement">Penempatan Siswa</TabsTrigger>
          <TabsTrigger value="transition">
            Kenaikan &amp; Perpindahan Kelas
          </TabsTrigger>
          <TabsTrigger value="alumni">Alumni</TabsTrigger>
        </TabsList>

        <TabsContent value="periods">
          <PeriodsTab periods={periods} onRequestReason={setReasonRequest} />
        </TabsContent>

        <TabsContent value="classes">
          <ClassesTab periods={periods} onRequestReason={setReasonRequest} />
        </TabsContent>

        <TabsContent value="placement">
          <PlacementTab periods={periods} onRequestReason={setReasonRequest} />
        </TabsContent>

        <TabsContent value="transition">
          <BatchTransitionTab
            periods={periods}
            onRequestReason={setReasonRequest}
          />
        </TabsContent>

        <TabsContent value="alumni">
          <AlumniTab periods={periods} />
        </TabsContent>
      </Tabs>

      <ReasonDialog
        request={reasonRequest}
        onClose={() => setReasonRequest(null)}
      />
    </div>
  );
}
