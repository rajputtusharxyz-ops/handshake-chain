import { NextRequest, NextResponse } from "next/server";
import { getEffectiveTodayIST, getPuzzleForDate } from "@/lib/puzzle-service";

export async function GET(request: NextRequest) {
  try {
    const { effectiveTodayIST } = await getEffectiveTodayIST();
    const requestedDate =
      request.nextUrl.searchParams.get("date")?.trim() || effectiveTodayIST;
    const weekStart = request.nextUrl.searchParams.get("weekStart")?.trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      return NextResponse.json(
        { error: "Invalid date format. Expected YYYY-MM-DD." },
        { status: 400 }
      );
    }

    if (requestedDate > effectiveTodayIST) {
      return NextResponse.json(
        { error: "This puzzle is locked until the scheduled daily reset." },
        { status: 403 }
      );
    }

    const puzzle = await getPuzzleForDate(requestedDate, weekStart);
    if (!puzzle) {
      return NextResponse.json(
        {
          error: "No valid daily puzzle available for this date.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(puzzle, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load puzzle";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
