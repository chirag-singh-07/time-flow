import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function BatchGeneratorPage() {
  return (
    <PhasePlaceholder
      title="Batch Generator"
      description="Queue and render multiple countdown videos concurrently via BullMQ background workers."
      phase="Phase 4"
      capabilities={[
        "Multi-timer batch table & configuration duplication",
        "CSV batch import with schema validation",
        "Resource-aware BullMQ concurrency controls",
        "Pause, resume, cancel, and retry failed jobs",
      ]}
    />
  );
}
