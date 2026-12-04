import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function LibraryPage() {
  return (
    <PhasePlaceholder
      title="Video Library"
      description="Browse, preview, download, and manage all rendered countdown videos."
      phase="Phase 5–7"
      capabilities={[
        "Search, filter, and sort generated videos",
        "Inline video preview & MP4 download",
        "Edit metadata, regenerate thumbnail, or re-upload",
        "Direct YouTube watch links",
      ]}
    />
  );
}
