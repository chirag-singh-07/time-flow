import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function ThumbnailsPage() {
  return (
    <PhasePlaceholder
      title="Thumbnail Studio"
      description="Generate crisp 1280×720 YouTube thumbnails with HTML/CSS templates and Playwright capture."
      phase="Phase 5"
      capabilities={[
        "1280×720 16:9 high-contrast YouTube templates",
        "Playwright headless Chromium screenshot rendering",
        "Editable headline, duration badge, and glow effects",
        "Live preview and regeneration before upload",
      ]}
    />
  );
}
