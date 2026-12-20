import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { generateIcsCalendar, getUnifiedCalendarData } from "@/lib/data/repository";

export async function GET(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const idsParam = request.nextUrl.searchParams.get("ids");
  const selectedIds = idsParam ? new Set(idsParam.split(",").filter(Boolean)) : null;

  const { items } = await getUnifiedCalendarData(session);
  const filtered = selectedIds ? items.filter((i) => selectedIds.has(i.id)) : items;
  const ics = generateIcsCalendar(filtered);

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="catalystops-calendar-${new Date()
        .toISOString()
        .slice(0, 10)}.ics"`,
    },
  });
}
