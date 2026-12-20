import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import {
  aiOutreachDraftInputSchema,
  aiOutreachDraftOutputSchema,
} from "@/lib/ai/schemas";
import { retrieveGroundedContext } from "@/lib/ai/grounding";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`outreach-draft:${session.userId}`, session.isDemoUser);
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
  const parsed = aiOutreachDraftInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid outreach draft input" },
      { status: 400 }
    );
  }

  const grounded = await retrieveGroundedContext(
    session,
    `${parsed.data.organisationName} ${parsed.data.emailType} partnerships`,
    { includeWorkspaceOps: false, maxKnowledge: 4 }
  );

  const defaultCc = parsed.data.defaultCc || "devcatalyst.2025@gmail.com";

  const systemInstruction = `You draft clear, respectful, practical outreach emails for a student tech community operations team.
STRICT ANTI-HALLUCINATION RULES:
1. NEVER invent contact names, company achievements, financial commitments, sponsorship amounts, or previous conversations.
2. If pointOfContact is missing, use a neutral greeting such as "Hi [Organisation] Team," or "Hello Team,".
3. Use ONLY the provided organisation details, event context, and outreach purpose.
4. Always include "${defaultCc}" in recommended_cc.
5. This is ONLY a draft for human/admin review — never claim the email was sent.
6. Return ONLY valid JSON matching the schema.`;

  const prompt = `Email Type: ${parsed.data.emailType}
Tone: ${parsed.data.tone || "Professional, concise, and warm"}
Organisation Name: ${parsed.data.organisationName}
Organisation Website: ${parsed.data.organisationWebsite || "Not provided"}
Industry: ${parsed.data.industry || "Not provided"}
Point of Contact: ${parsed.data.pointOfContact || "Not provided"}
Designation: ${parsed.data.contactDesignation || "Not provided"}
Outreach Purpose: ${parsed.data.outreachPurpose}
Collaboration Details: ${parsed.data.collaborationDetails || "Not provided"}
Event Context: ${parsed.data.eventContext || "Not provided"}
Official Sender Address: ${parsed.data.senderEmail || "partnerships@devcatalyst.in"}
Default CC: ${defaultCc}

Verified Community Context:
${grounded.contextText}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: aiOutreachDraftOutputSchema,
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
    draft: aiResult.data,
  });
}
