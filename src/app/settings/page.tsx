import { PageFrame } from "@/components/layout/page-frame";
import { SettingsClient } from "@/components/settings/settings-client";

export default function SettingsPage() {
  return (
    <PageFrame
      title="Settings"
      subtitle="Manage workspace identity, AI configuration status, data export, and source disclosures."
    >
      <SettingsClient />
    </PageFrame>
  );
}
