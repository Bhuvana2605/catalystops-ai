import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import {
  taskExtractionInputSchema,
  taskExtractionOutputSchema,
} from "@/lib/ai/schemas";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`task-extract:${session.userId}`, session.isDemoUser);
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
  const parsed = taskExtractionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message || "Invalid task extraction input",
      },
      { status: 400 }
    );
  }

  const today = new Date().toISOString().slice(0, 10);

  const systemInstruction = `You extract actionable tasks from meeting notes, planning discussions, or messages.
Current date in Asia/Kolkata: ${today}.
STRICT RULES:
1. If a responsible person is NOT explicitly stated in the text, set "assigned_responsibility" to null. NEVER invent or guess an owner.
2. If a deadline or due date is NOT stated in the text, set both "due_date_text" and "due_date_iso" to null. NEVER invent a deadline.
3. Only set "due_date_iso" (YYYY-MM-DD) when a concrete or clearly resolvable date is mentioned; otherwise keep "due_date_iso" null and put the raw phrase in "due_date_text".
4. Extract expected deliverable if stated, otherwise set "deliverable" to null.
5. Return ONLY valid JSON matching the schema.`;

  const prompt = `Context label: ${
    parsed.data.contextLabel || "Operational Notes"
  }\n\nSource Text:\n${parsed.data.sourceText}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: taskExtractionOutputSchema,
    temperature: 0.1,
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
    extraction: aiResult.data,
  });
}
