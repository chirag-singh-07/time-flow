import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function UploadsPage() {
  return (
    <PhasePlaceholder
      title="Upload Manager"
      description="Track YouTube Data API v3 resumable uploads, custom thumbnails, and retry states."
      phase="Phase 6"
      capabilities={[
        "Resumable upload protocol for large MP4 files",
        "Automatic custom thumbnail & metadata attachment",
        "Duplicate upload protection and retry with backoff",
        "Live byte-level upload progress tracking",
      ]}
    />
  );
}
