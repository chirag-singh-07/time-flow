import { PhasePlaceholder } from "@/components/layout/PhasePlaceholder";

export default function ChannelsPage() {
  return (
    <PhasePlaceholder
      title="YouTube Channels"
      description="Connect and manage YouTube channels securely via Google OAuth 2.0."
      phase="Phase 6"
      capabilities={[
        "Official Google OAuth 2.0 authorization flow",
        "AES-256-GCM encrypted token storage & refresh",
        "API quota & unverified-project restriction diagnostics",
        "Multi-channel connection management",
      ]}
    />
  );
}
