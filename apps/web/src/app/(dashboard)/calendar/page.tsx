import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function CalendarPage() {
  return (
    <PhasePlaceholder
      title="Publishing Calendar"
      description="Schedule automated YouTube releases with timezone support and recurring intervals."
      phase="Phase 7"
      capabilities={[
        "Date, time, and timezone-aware scheduling",
        "Daily, weekly, and custom interval rules",
        "Private upload + YouTube publishAt scheduling",
        "Edit or cancel upcoming scheduled releases",
      ]}
    />
  );
}
