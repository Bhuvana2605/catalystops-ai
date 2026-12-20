import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { retrieveGroundedContext } from "@/lib/ai/grounding";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { eventPlannerInputSchema, eventPlannerOutputSchema } from "@/lib/ai/schemas";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`event-plan:${session.userId}`, session.isDemoUser);
  if (!rl.allowed) {
    return NextResponse.json(
      { available: false, errorCode: "RATE_LIMIT_EXCEEDED", message: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = eventPlannerInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid event planner input" },
      { status: 400 }
    );
  }

  const context = await retrieveGroundedContext(
    session,
    `${parsed.data.title} ${parsed.data.category} workshop hackathon volunteer`,
    { includeWorkspaceOps: false, maxKnowledge: 5 }
  );

  const systemInstruction = `You are a senior event operations coordinator building an actionable event preparation plan.
Return ONLY valid JSON matching this exact structure:
{
  "preparation_timeline": [{ "phase": string, "timeframe": string, "objectives": string[] }],
  "task_checklist": [{ "title": string, "description": string, "priority": "Low"|"Medium"|"High"|"Urgent", "proposed_responsibility": string|null, "suggested_due_days_before": number|null, "category": string }],
  "proposed_responsibilities": [{ "role": string, "duties": string[] }],
  "logistics_checklist": string[],
  "marketing_plan": string[],
  "risk_assessment": [{ "risk": string, "severity": "Low"|"Medium"|"High", "mitigation": string }],
  "event_day_agenda": [{ "time_slot": string, "session": string, "owner": string }],
  "post_event_follow_up": string[]
}
Do not invent factual claims about past DevCatalyst attendance or sponsorship money. Mark operational proposals clearly as practical suggestions.`;

  const prompt = `Reference context:\n${context.contextText}\n\nGenerate a structured preparation plan for this event:
- Title: ${parsed.data.title}
- Category: ${parsed.data.category}
- Date: ${parsed.data.eventDate || "Unspecified"}
- Venue: ${parsed.data.venue || "Unspecified"}
- Description: ${parsed.data.description || "None provided"}
- Collaborators: ${(parsed.data.collaborators ?? []).join(", ") || "None specified"}
- Constraints / Notes: ${parsed.data.constraints || "Standard student tech community event operations"}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: eventPlannerOutputSchema,
    temperature: 0.25,
  });

  if (!aiResult.ok) {
    return NextResponse.json(
      { available: false, errorCode: aiResult.errorCode, message: aiResult.message },
      { status: aiResult.status }
    );
  }

  return NextResponse.json({
    available: true,
    model: aiResult.model,
    plan: aiResult.data,
  });
}
