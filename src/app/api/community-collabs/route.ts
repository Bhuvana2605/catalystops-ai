import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  createCommunityCollab,
  listCommunityCollabs,
} from "@/lib/data/repository";
import {
  COMMUNITY_COLLAB_CHANNELS,
  COMMUNITY_COLLAB_PROGRESSES,
} from "@/lib/types";

const createCollabSchema = z.object({
  contact_name: z.string().trim().min(1, "Person's name is required").max(200),
  community_name: z.string().max(200).nullable().optional(),
  talking_to: z.string().max(200).nullable().optional(),
  email_sent_to: z.string().trim().max(200).nullable().optional(),
  progress: z
    .enum(COMMUNITY_COLLAB_PROGRESSES as [string, ...string[]])
    .optional(),
  collaboration_type: z.string().max(2000).nullable().optional(),
  communication_channel: z
    .enum(COMMUNITY_COLLAB_CHANNELS as [string, ...string[]])
    .optional(),
  shared_link: z.string().max(1000).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const result = await listCommunityCollabs(session);
    return NextResponse.json(result);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to load community collaborations";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createCollabSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid collaboration payload" },
      { status: 400 }
    );
  }

  try {
    const record = await createCommunityCollab(
      session,
      parsed.data as Parameters<typeof createCommunityCollab>[1]
    );
    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to add community collaboration";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
