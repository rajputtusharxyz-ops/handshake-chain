import { NextRequest, NextResponse } from "next/server";
import { getEffectiveTodayIST, getWeekStripForDate } from "@/lib/puzzle-service";

export async function GET(request: NextRequest) {
  try {
    const { effectiveTodayIST } = await getEffectiveTodayIST();
    const start = request.nextUrl.searchParams.get("start")?.trim() || effectiveTodayIST;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      return NextResponse.json(
        { error: "Invalid start date format. Expected YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const weekStrip = await getWeekStripForDate(start);
    return NextResponse.json(weekStrip, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load week strip";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
