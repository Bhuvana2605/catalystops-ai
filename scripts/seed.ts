import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables."
    );
    process.exit(1);
  }

  const seedPath = path.join(process.cwd(), "data", "devcatalyst-public-seed.json");
  const raw = fs.readFileSync(seedPath, "utf-8");
  const seed = JSON.parse(raw);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log("Seeding knowledge_sources...");
  const { error: srcErr } = await supabase
    .from("knowledge_sources")
    .upsert(seed.knowledge_sources, { onConflict: "id" });
  if (srcErr) throw srcErr;

  console.log("Seeding public events...");
  const { error: evtErr } = await supabase
    .from("events")
    .upsert(seed.events, { onConflict: "id" });
  if (evtErr) throw evtErr;

  console.log("Seeding public partners...");
  const { error: ptrErr } = await supabase
    .from("partners")
    .upsert(seed.partners, { onConflict: "id" });
  if (ptrErr) throw ptrErr;

  console.log("Seeding public knowledge_records...");
  const { error: kbErr } = await supabase
    .from("knowledge_records")
    .upsert(seed.knowledge_records, { onConflict: "id" });
  if (kbErr) throw kbErr;

  console.log("Idempotent public seed completed successfully.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
