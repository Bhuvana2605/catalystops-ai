import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import {
  aiTemplateGenerationInputSchema,
  aiTemplateGenerationOutputSchema,
} from "@/lib/ai/schemas";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`template-gen:${session.userId}`, session.isDemoUser);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        available: false,
        errorCode: "RATE_LIMIT_EXCEEDED",
        message: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.`,
      },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = aiTemplateGenerationInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid template prompt" },
      { status: 400 }
    );
  }

  const systemInstruction = `You design practical, structured operational project templates for DevCatalyst student tech community operations.
STRICT RULES:
1. Use placeholder roles like Person A, Person B, Person C or clear role placeholders (never invent real people's names).
2. Provide realistic relative_deadline_guidance (e.g. "7 days before event", "Before registration opens", "Within 48 hours") and matching anchor_type ("event_start", "event_end", "registration_open", "registration_close", "submission_deadline", or "manual") + relative_offset_days (integer or null).
3. Never invent specific calendar dates.
4. Keep tasks concise, actionable, with clear deliverables.
5. Return ONLY valid JSON matching the schema.`;

  const prompt = `Event type hint: ${
    parsed.data.eventType || "General Event"
  }\n\nProcess / Event Description:\n${parsed.data.prompt}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: aiTemplateGenerationOutputSchema,
    temperature: 0.25,
  });

  if (!aiResult.ok) {
    return NextResponse.json(
      {
        available: false,
        errorCode: aiResult.errorCode,
        message: aiResult.message,
      },
      { status: aiResult.status }
    );
  }

  return NextResponse.json({
    available: true,
    model: aiResult.model,
    proposedTemplate: aiResult.data,
  });
}
