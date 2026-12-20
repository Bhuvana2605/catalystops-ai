import { NextResponse } from "next/server";
import { getGeminiModelName, isGeminiConfigured, isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    ai: {
      configured: isGeminiConfigured(),
      model: getGeminiModelName(),
    },
    database: {
      supabaseConfigured: isSupabaseConfigured(),
      mode: isSupabaseConfigured() ? "supabase" : "isolated-demo-store",
    },
  });
}
