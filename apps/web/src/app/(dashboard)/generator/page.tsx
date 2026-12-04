import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function VideoGeneratorPage() {
  return (
    <PhasePlaceholder
      title="Video Generator"
      description="Render frame-accurate MP4 videos using Remotion and FFmpeg H.264/AAC encoding."
      phase="Phase 3"
      capabilities={[
        "1080p, 1440p QHD, and 4K UHD output",
        "16:9, 9:16 vertical, and 1:1 square formats",
        "Hybrid FFmpeg fast-path for long static timers (up to 24h)",
        "Live SSE render progress, validation, and MP4 download",
      ]}
    />
  );
}
