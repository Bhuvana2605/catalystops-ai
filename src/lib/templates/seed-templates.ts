import templateSeed from "../../../data/devcatalyst-templates-seed.json";
import type { TemplateRecord } from "@/lib/types";

export function getOfficialSeedTemplates(): TemplateRecord[] {
  const raw = templateSeed.templates as Array<Record<string, unknown>>;
  const now = "2026-12-18T00:00:00Z";
  return raw.map((t) => ({
    ...(t as unknown as TemplateRecord),
    workspace_id: null,
    created_by: null,
    created_at: now,
    updated_at: now,
  }));
}
