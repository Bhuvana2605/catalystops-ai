import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { retrieveGroundedContext } from "@/lib/ai/grounding";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import {
  partnershipAssistantInputSchema,
  partnershipAssistantOutputSchema,
} from "@/lib/ai/schemas";
import { listPartners } from "@/lib/data/repository";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`partner:${session.userId}`, session.isDemoUser);
  if (!rl.allowed) {
    return NextResponse.json(
      { available: false, errorCode: "RATE_LIMIT_EXCEEDED", message: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = partnershipAssistantInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid partnership assistant request" }, { status: 400 });
  }

  const partners = await listPartners(session);
  const partner = partners.find((p) => p.id === parsed.data.partnerId);
  if (!partner) {
    return NextResponse.json({ error: "Partner record not found" }, { status: 404 });
  }

  const context = await retrieveGroundedContext(
    session,
    `${partner.organisation_name} partnerships collaboration policy`,
    { includeWorkspaceOps: false, maxKnowledge: 5 }
  );

  const systemInstruction = `You are a partnerships coordinator drafting professional operational materials.
Return ONLY valid JSON:
{
  "title": string,
  "subject": string | null,
  "content": string,
  "recommended_cc": string[],
  "suggested_next_steps": string[]
}
Rules:
- Respect the DevCatalyst public email policy: include "devcatalyst.2025@gmail.com" in recommended_cc for official DevCatalyst partnership correspondence.
- Never claim sponsorship amounts, past attendance numbers, or confirmed commitments not present in the record.
- Distinguish verified public collaborator information from simulated or proposed items.`;

  const prompt = `${context.contextText}

Partner Record:
- Name: ${partner.organisation_name}
- Classification: ${partner.data_classification}
- Relationship Type: ${partner.relationship_type}
- Collaboration Interest: ${partner.collaboration_interest || "Not specified"}
- Pipeline Stage: ${partner.pipeline_stage || "Not applicable (Public Reference)"}
- Notes: ${partner.notes || "None"}

Requested Output Type: ${parsed.data.assistType}
Additional Context: ${parsed.data.additionalContext || "None"}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: partnershipAssistantOutputSchema,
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
