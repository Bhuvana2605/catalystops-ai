import { NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateStructuredWithGemini } from "@/lib/ai/gemini";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { taskPrioritizationOutputSchema } from "@/lib/ai/schemas";
import { listTasks } from "@/lib/data/repository";
import { isTaskOverdue } from "@/lib/utils";

export async function POST() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`task-prio:${session.userId}`, session.isDemoUser);
  if (!rl.allowed) {
    return NextResponse.json(
      { available: false, errorCode: "RATE_LIMIT_EXCEEDED", message: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const tasks = await listTasks(session);
  const openTasks = tasks.filter((t) => t.status !== "Completed");
  if (openTasks.length === 0) {
    return NextResponse.json(
      { error: "There are no open tasks to prioritise." },
      { status: 400 }
    );
  }

  const systemInstruction = `You are an executive operations lead prioritising open tasks.
Return ONLY valid JSON:
{
  "overall_focus": string,
  "prioritised_items": [
    {
      "task_id": string,
      "recommended_rank": number,
      "recommended_priority": "Low" | "Medium" | "High" | "Urgent",
      "rationale": string
    }
  ]
}
Prioritise overdue tasks, blocking event logistics, and time-sensitive partner follow-ups first. Use the exact task_id values provided.`;

  const taskListText = openTasks
    .map(
      (t) =>
        `ID: ${t.id} | Title: ${t.title} | Current Priority: ${t.priority} | Status: ${
          t.status
        } | Due: ${t.due_date || "Unspecified"} | Overdue: ${isTaskOverdue(t)} | Related: ${
          t.related_label || "None"
        }`
    )
    .join("\n");

  const aiResult = await generateStructuredWithGemini({
    systemInstruction,
    prompt: `Today: ${new Date().toISOString().slice(0, 10)}\n\nOpen Tasks:\n${taskListText}`,
    schema: taskPrioritizationOutputSchema,
    temperature: 0.2,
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
    prioritization: aiResult.data,
  });
}
