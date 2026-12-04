"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface DatePoint {
  date: string;
  count: number;
}

interface StatusPoint {
  status: string;
  count: number;
}

function MiniBarChart({
  title,
  subtitle,
  data,
  barClass,
}: {
  title: string;
  subtitle: string;
  data: DatePoint[];
  barClass: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
        <CardDescription>{subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex h-36 items-end gap-2 pt-4">
          {data.map((item) => {
            const pct = Math.max(8, Math.round((item.count / max) * 100));
            return (
              <div key={item.date} className="flex flex-1 flex-col items-center gap-2">
                <div className="relative flex h-24 w-full items-end justify-center rounded-lg bg-white/[0.02] p-1">
                  <div
                    className={`w-full rounded-md transition-all duration-300 ${barClass}`}
                    style={{ height: `${item.count === 0 ? 6 : pct}%`, opacity: item.count === 0 ? 0.25 : 1 }}
                    title={`${item.date}: ${item.count}`}
                  />
                </div>
                <span className="text-[10px] text-slate-500 tabular-nums">
                  {item.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export function OverviewCharts({
  videosOverTime,
  uploadActivity,
  publishingSchedule,
  productionStatus,
}: {
  videosOverTime: DatePoint[];
  uploadActivity: DatePoint[];
  publishingSchedule: DatePoint[];
  productionStatus: StatusPoint[];
}) {
  const totalStatusCount = productionStatus.reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <MiniBarChart
        title="Videos Generated"
        subtitle="Last 7 days render output"
        data={videosOverTime}
        barClass="bg-gradient-to-t from-indigo-600 to-blue-400"
      />
      <MiniBarChart
        title="Upload Activity"
        subtitle="YouTube upload jobs (7d)"
        data={uploadActivity}
        barClass="bg-gradient-to-t from-blue-600 to-cyan-400"
      />
      <MiniBarChart
        title="Publishing Schedule"
        subtitle="Upcoming 7-day queue"
        data={publishingSchedule}
        barClass="bg-gradient-to-t from-violet-600 to-fuchsia-400"
      />
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Production Status</CardTitle>
          <CardDescription>Pipeline distribution across videos</CardDescription>
        </CardHeader>
        <CardContent>
          {totalStatusCount === 0 ? (
            <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500">
              No rendered videos recorded yet
            </div>
          ) : (
            <div className="space-y-2.5 pt-2">
              {productionStatus.map((item) => {
                const pct = Math.round((item.count / totalStatusCount) * 100);
                return (
                  <div key={item.status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{item.status}</span>
                      <span className="text-slate-400 tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
