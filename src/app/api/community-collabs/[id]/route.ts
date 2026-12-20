import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceSession } from "@/lib/auth/session";
import {
  deleteCommunityCollab,
  updateCommunityCollab,
} from "@/lib/data/repository";
import {
  COMMUNITY_COLLAB_CHANNELS,
  COMMUNITY_COLLAB_PROGRESSES,
} from "@/lib/types";

const patchCollabSchema = z.object({
  contact_name: z.string().trim().min(1).max(200).optional(),
  community_name: z.string().max(200).nullable().optional(),
  talking_to: z.string().max(200).nullable().optional(),
  email_sent_to: z.string().trim().max(200).optional(),
  progress: z
    .enum(COMMUNITY_COLLAB_PROGRESSES as [string, ...string[]])
    .optional(),
  collaboration_type: z.string().max(2000).optional(),
  communication_channel: z
    .enum(COMMUNITY_COLLAB_CHANNELS as [string, ...string[]])
    .optional(),
  shared_link: z.string().max(1000).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchCollabSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload" },
      { status: 400 }
    );
  }

  try {
    const record = await updateCommunityCollab(
      session,
      id,
      parsed.data as Parameters<typeof updateCommunityCollab>[2]
    );
    return NextResponse.json({ record });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to update community collaboration";
    const status = msg.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  try {
    await deleteCommunityCollab(session, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to delete community collaboration";
    const status = msg.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
