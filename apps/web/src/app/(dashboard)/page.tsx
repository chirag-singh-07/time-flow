import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Film,
  HardDrive,
  Timer,
  UploadCloud,
  Youtube,
} from "lucide-react";
import { formatBytes, formatCountdown } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OverviewCharts } from "@/components/dashboard/OverviewCharts";

export default async function OverviewPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await getDashboardData(session.userId);

  const kpis = [
    {
      label: "Generated Videos",
      value: data.totals.generatedVideos,
      icon: Film,
      accent: "text-indigo-400",
    },
    {
      label: "Uploaded Videos",
      value: data.totals.uploadedVideos,
      icon: UploadCloud,
      accent: "text-blue-400",
    },
    {
      label: "Scheduled Videos",
      value: data.totals.scheduledVideos,
      icon: CalendarClock,
      accent: "text-violet-400",
    },
    {
      label: "Published Videos",
      value: data.totals.publishedVideos,
      icon: CheckCircle2,
      accent: "text-emerald-400",
    },
    {
      label: "Failed Render Jobs",
      value: data.totals.failedJobs,
      icon: AlertTriangle,
      accent: data.totals.failedJobs > 0 ? "text-red-400" : "text-slate-400",
    },
    {
      label: "Storage Used",
      value: formatBytes(data.totals.storageBytes),
      icon: HardDrive,
      accent: "text-cyan-400",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Studio Overview
          </h1>
          <p className="text-sm text-slate-400">
            Live production metrics, active render pipeline, and YouTube distribution status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="accent">
            <Timer className="h-3 w-3" />
            {data.totals.savedTimerConfigs} Saved Timer Configs
          </Badge>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="hover:border-white/15 transition-colors">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">{kpi.label}</span>
                  <Icon className={`h-4 w-4 ${kpi.accent}`} />
                </div>
                <div className="mt-3 text-2xl font-semibold tracking-tight text-white tabular-nums">
                  {kpi.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts */}
      <OverviewCharts
        videosOverTime={data.charts.videosOverTime}
        uploadActivity={data.charts.uploadActivity}
        publishingSchedule={data.charts.publishingSchedule}
        productionStatus={data.charts.productionStatus}
      />

      {/* Operational Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Active Rendering Jobs */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-indigo-400" />
                Current Rendering Jobs
              </CardTitle>
              <CardDescription>Queued and running worker jobs from PostgreSQL</CardDescription>
            </div>
            <Link href="/generator" className="text-xs text-indigo-400 hover:text-indigo-300">
              Open Generator
            </Link>
          </CardHeader>
          <CardContent>
            {data.activeRenderJobs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                No active render jobs. Configure a timer in{" "}
                <Link href="/timer-studio" className="text-indigo-400 underline">
                  Timer Studio
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-3">
                {data.activeRenderJobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-xl border border-white/[0.06] bg-[#090b12] p-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">{job.timerName}</span>
                      <Badge variant="accent">{job.status}</Badge>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full bg-indigo-500"
                        style={{ width: `${Math.round(job.progress)}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>
                        {job.resolution} @ {job.fps} FPS
                      </span>
                      <span>{Math.round(job.progress)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* YouTube Channel Connection Status */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Youtube className="h-4 w-4 text-red-400" />
                YouTube Channel Status
              </CardTitle>
              <CardDescription>Connected Google OAuth 2.0 channels</CardDescription>
            </div>
            <Link href="/channels" className="text-xs text-indigo-400 hover:text-indigo-300">
              Manage Channels
            </Link>
          </CardHeader>
          <CardContent>
            {data.youtubeChannels.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center space-y-2">
                <p className="text-xs text-slate-400">
                  No YouTube channel connected yet.
                </p>
                <p className="text-[11px] text-slate-500">
                  Google OAuth 2.0 integration will be wired in Phase 6.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.youtubeChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#090b12] p-3"
                  >
                    <div>
                      <p className="text-xs font-medium text-white">{ch.channelTitle}</p>
                      <p className="text-[11px] text-slate-400">
                        ID: {ch.channelId} · Quota used today: {ch.quotaUsedToday}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!ch.isVerifiedProject && (
                        <Badge variant="warning">Unverified API Project</Badge>
                      )}
                      <Badge variant="success">{ch.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Production Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Production Activity</CardTitle>
              <CardDescription>Latest generated video assets</CardDescription>
            </div>
            <Link href="/library" className="text-xs text-indigo-400 hover:text-indigo-300">
              View Library
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                No videos rendered yet. Saved timer presets are ready in Timer Studio.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#090b12] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-medium text-white">{item.title}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatCountdown(item.durationSeconds).formatted} · {item.resolution}
                      </p>
                    </div>
                    <Badge variant="default">{item.workflowStatus}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Scheduled Videos */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Scheduled Videos</CardTitle>
              <CardDescription>Automated publishing calendar queue</CardDescription>
            </div>
            <Link href="/calendar" className="text-xs text-indigo-400 hover:text-indigo-300">
              Open Calendar
            </Link>
          </CardHeader>
          <CardContent>
            {data.upcomingScheduled.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                No upcoming scheduled YouTube publications.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.upcomingScheduled.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#090b12] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-medium text-white">{item.videoTitle}</p>
                      <p className="text-[11px] text-slate-400">
                        {item.channelTitle} · {new Date(item.scheduledAt).toLocaleString()} ({item.timezone})
                      </p>
                    </div>
                    <Badge variant="accent">{item.visibility}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
