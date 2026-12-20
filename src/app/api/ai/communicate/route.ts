import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { retrieveGroundedContext } from "@/lib/ai/grounding";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import {
  communicationDraftInputSchema,
  communicationDraftOutputSchema,
} from "@/lib/ai/schemas";
import { listEvents, listPartners } from "@/lib/data/repository";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`comm:${session.userId}`, session.isDemoUser);
  if (!rl.allowed) {
    return NextResponse.json(
      { available: false, errorCode: "RATE_LIMIT_EXCEEDED", message: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = communicationDraftInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid communication request" },
      { status: 400 }
    );
  }

  const [events, partners, context] = await Promise.all([
    listEvents(session),
    listPartners(session),
    retrieveGroundedContext(
      session,
      `${parsed.data.communicationType} email policy contact partnerships`,
      { includeWorkspaceOps: false, maxKnowledge: 4 }
    ),
  ]);

  const relatedEvent = parsed.data.relatedEventId
    ? events.find((e) => e.id === parsed.data.relatedEventId)
    : null;
  const relatedPartner = parsed.data.relatedPartnerId
    ? partners.find((p) => p.id === parsed.data.relatedPartnerId)
    : null;

  const systemInstruction = `You draft professional business and community operations emails for review.
Return ONLY valid JSON:
{
  "subject": string,
  "body": string,
  "suggested_to": string[],
  "suggested_cc": string[],
  "policy_note": string
}
Rules:
- If includeDevCatalystCcPolicy is true, always include "devcatalyst.2025@gmail.com" in "suggested_cc" and note the official DevCatalyst CC policy in "policy_note".
- Never invent confirmed dates, sponsorship amounts, or personal contact details not supplied. Use placeholders like [Recipient Email] if no email was given.
- This is a draft for human review only; never claim the email has been sent.`;

  const prompt = `${context.contextText}

Communication Request:
- Type: ${parsed.data.communicationType}
- Tone: ${parsed.data.tone}
- Purpose: ${parsed.data.purpose}
- Recipient Name: ${parsed.data.recipientName || "Not specified"}
- Recipient Email: ${parsed.data.recipientEmail || "Not specified"}
- Include DevCatalyst CC Policy: ${parsed.data.includeDevCatalystCcPolicy}
- Related Event: ${relatedEvent ? `${relatedEvent.title} (${relatedEvent.data_classification}, Date: ${relatedEvent.event_date || "Not set"}, Venue: ${relatedEvent.venue || "Not set"})` : "None"}
- Related Partner: ${relatedPartner ? `${relatedPartner.organisation_name} (${relatedPartner.data_classification})` : "None"}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: communicationDraftOutputSchema,
    temperature: 0.3,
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
    draft: aiResult.data,
  });
}
