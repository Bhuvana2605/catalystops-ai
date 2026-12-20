import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { retrieveGroundedContext } from "@/lib/ai/grounding";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { reportGenerationInputSchema, reportGenerationOutputSchema } from "@/lib/ai/schemas";
import { getDashboardMetrics } from "@/lib/data/repository";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`report:${session.userId}`, session.isDemoUser);
  if (!rl.allowed) {
    return NextResponse.json(
      { available: false, errorCode: "RATE_LIMIT_EXCEEDED", message: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = reportGenerationInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid report generation input" },
      { status: 400 }
    );
  }

  const [metrics, context] = await Promise.all([
    getDashboardMetrics(session),
    retrieveGroundedContext(session, `${parsed.data.reportType} ${parsed.data.rawNotes || ""}`, {
      includeWorkspaceOps: true,
      maxKnowledge: 6,
    }),
  ]);

  const systemInstruction = `You are a senior business operations analyst generating structured executive documents, meeting summaries, management reports, and SOPs.
Return ONLY valid JSON:
{
  "title": string,
  "content_markdown": string,
  "verified_facts": string[],
  "proposed_recommendations": string[]
}
CRITICAL RULES:
1. Clearly separate Verified / Observed Facts (from the database and pasted notes) from Proposed Recommendations (AI-suggested actions).
2. In "content_markdown", use clean headings, bullet lists, and tables where helpful. Explicitly label simulated operational figures as Simulated and verified DevCatalyst public figures as Public Verified.
3. Never invent attendance numbers, revenue, sponsorship sums, or unstated dates.`;

  const prompt = `Document Type: ${parsed.data.reportType}
Requested Title: ${parsed.data.title || "Auto-generate descriptive title"}

Live Workspace Metrics Snapshot:
- Public Verified Events Conducted: ${metrics.portfolio.totalEventsConducted} (+ ${metrics.portfolio.communityFolderCount} community photo folder)
- Public Gallery Photos: ${metrics.portfolio.galleryPhotoCount}
- Public Verified Collaborators & Documented Partners: ${metrics.portfolio.publiclyDocumentedCollaborators}
- Workspace Pending Tasks: ${metrics.operational.pendingTasksCount} (Overdue: ${metrics.operational.overdueTasksCount})
- Workspace Upcoming Planned Events: ${metrics.operational.upcomingEventsCount}
- Workspace Pending Outreach Approvals: ${metrics.operational.pendingOutreachApprovalsCount}

${context.contextText}

Pasted Notes / Input Material:
${parsed.data.rawNotes || "No meeting notes pasted; generate from current workspace and public knowledge records."}`;

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt,
    schema: reportGenerationOutputSchema,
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
    report: aiResult.data,
  });
}
