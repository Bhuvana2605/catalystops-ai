import type { WorkspaceSession } from "@/lib/auth/session";
import {
  listEvents,
  listPartners,
  listTasks,
  searchKnowledgeRecords,
} from "@/lib/data/repository";
import type { AICitation, KnowledgeRecord } from "@/lib/types";
import { isTaskOverdue } from "@/lib/utils";

export interface GroundedContextBundle {
  knowledgeRecords: KnowledgeRecord[];
  citations: AICitation[];
  contextText: string;
}

export async function retrieveGroundedContext(
  session: WorkspaceSession,
  query: string,
  options?: { includeWorkspaceOps?: boolean; maxKnowledge?: number }
): Promise<GroundedContextBundle> {
  const maxKnowledge = options?.maxKnowledge ?? 8;
  const includeWorkspaceOps = options?.includeWorkspaceOps ?? true;

  let kbMatches = await searchKnowledgeRecords(session, query, maxKnowledge);
  if (kbMatches.length === 0) {
    // Provide baseline org/comms/events summary if query is broad or operational
    kbMatches = await searchKnowledgeRecords(session, "", 5);
  }

  const citations: AICitation[] = kbMatches.map((r) => ({
    record_id: r.id,
    title: r.title,
    source_url: r.source_url,
    data_classification: r.data_classification,
    category: r.category,
  }));

  const kbSection = kbMatches
    .map(
      (r, idx) =>
        `[KB-${idx + 1}] (${r.data_classification} | ${r.category}) ${r.title}\nSource: ${
          r.source_url || "User Workspace"
        } | Extracted: ${r.extracted_at.slice(0, 10)}\nContent: ${r.content}`
    )
    .join("\n\n");

  let opsSection = "";
  if (includeWorkspaceOps) {
    const [events, partners, tasks] = await Promise.all([
      listEvents(session),
      listPartners(session),
      listTasks(session),
    ]);

    const workspaceEvents = events
      .filter((e) => e.data_classification !== "Public Verified")
      .slice(0, 8)
      .map(
        (e) =>
          `- [${e.data_classification}] ${e.title} | Category: ${e.category} | Status: ${e.status} | Date: ${
            e.event_date || "Not set"
          } | Venue: ${e.venue || "Not set"}`
      )
      .join("\n");

    const workspacePartners = partners
      .filter((p) => p.data_classification !== "Public Verified")
      .slice(0, 8)
      .map(
        (p) =>
          `- [${p.data_classification}] ${p.organisation_name} | Stage: ${
            p.pipeline_stage || "None"
          } | Next follow-up: ${p.next_follow_up_date || "None"} | Interest: ${
            p.collaboration_interest || "Unspecified"
          }`
      )
      .join("\n");

    const activeTasks = tasks
      .slice(0, 12)
      .map(
        (t) =>
          `- [${t.data_classification}] ${t.title} | Status: ${t.status} | Priority: ${
            t.priority
          } | Owner: ${t.assigned_responsibility || "Unspecified"} | Due: ${
            t.due_date || "Unspecified"
          }${isTaskOverdue(t) ? " [OVERDUE]" : ""}`
      )
      .join("\n");

    opsSection = `\n\n--- WORKSPACE OPERATIONAL RECORDS (SIMULATED / USER PROVIDED) ---\nPlanned Events:\n${
      workspaceEvents || "None"
    }\n\nPartnership Pipeline:\n${
      workspacePartners || "None"
    }\n\nOperational Tasks:\n${activeTasks || "None"}`;
  }

  return {
    knowledgeRecords: kbMatches,
    citations,
    contextText: `--- PUBLIC VERIFIED & WORKSPACE KNOWLEDGE BASE ---\n${kbSection}${opsSection}`,
  };
}
