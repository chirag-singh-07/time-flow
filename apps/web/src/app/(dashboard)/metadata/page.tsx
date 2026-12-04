import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function MetadataPage() {
  return (
    <PhasePlaceholder
      title="AI Metadata"
      description="Generate natural SEO-ready titles, descriptions, tags, hashtags, and playlist suggestions."
      phase="Phase 5"
      capabilities={[
        "Optional OpenAI / Gemini API key integration",
        "Deterministic rule-based fallback generator",
        "Multiple title suggestions & manual editing",
        "Reusable metadata templates",
      ]}
    />
  );
}
