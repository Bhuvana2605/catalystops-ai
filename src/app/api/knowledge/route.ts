import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  createUserKnowledgeRecord,
  listKnowledgeRecords,
  listKnowledgeSources,
  searchKnowledgeRecords,
  updateUserKnowledgeRecord,
} from "@/lib/data/repository";
import { KNOWLEDGE_CATEGORIES } from "@/lib/types";

const createKbSchema = z.object({
  category: z.enum([
    "Organisation information",
    "Events",
    "Collaborators",
    "Testimonials",
    "FAQs",
    "Communication policies",
    "Collaboration guidelines",
  ]),
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(10).max(6000),
  source_url: z.string().max(400).nullable().optional(),
});

export async function GET(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const category = request.nextUrl.searchParams.get("category") ?? "";
  const includeArchived = request.nextUrl.searchParams.get("archived") === "1";

  const [sources, records] = await Promise.all([
    listKnowledgeSources(session),
    q ? searchKnowledgeRecords(session, q, 30) : listKnowledgeRecords(session, includeArchived),
  ]);

  const filtered =
    category && KNOWLEDGE_CATEGORIES.includes(category as (typeof KNOWLEDGE_CATEGORIES)[number])
      ? records.filter((r) => r.category === category)
      : records;

  return NextResponse.json({ sources, records: filtered });
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createKbSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid knowledge record" }, { status: 400 });
  }

  const record = await createUserKnowledgeRecord(session, parsed.data);
  return NextResponse.json({ record }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Record id is required" }, { status: 400 });
  }

  try {
    const record = await updateUserKnowledgeRecord(session, body.id, {
      title: body.title,
      content: body.content,
      category: body.category,
      source_url: body.source_url,
      is_archived: body.is_archived,
    });
    return NextResponse.json({ record });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update record";
    return NextResponse.json({ error: msg }, { status: msg.includes("read-only") ? 403 : 400 });
  }
}
