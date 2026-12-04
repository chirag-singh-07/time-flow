import React from "react";
import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function PhasePlaceholder({
  title,
  description,
  phase,
  capabilities,
}: {
  title: string;
  description: string;
  phase: string;
  capabilities: string[];
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="text-sm text-slate-400">{description}</p>
        </div>
        <Badge variant="accent">
          <Layers className="h-3 w-3" />
          Scheduled for {phase}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Module Architecture Ready</CardTitle>
          <CardDescription>
            Database models and navigation routes are wired. Full execution engine lands in {phase}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {capabilities.map((cap) => (
              <li
                key={cap}
                className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#090b12] px-3.5 py-2.5 text-xs text-slate-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                {cap}
              </li>
            ))}
          </ul>

          <div className="pt-2">
            <Link
              href="/timer-studio"
              className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              <span>Create & configure timers in Timer Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
