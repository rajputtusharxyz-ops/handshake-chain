import { NextRequest, NextResponse } from "next/server";
import { getAllPeople } from "@/lib/db";
import { searchPeople } from "@/lib/search";

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    const people = await getAllPeople();

    if (q) {
      const results = searchPeople(q, people, { limit: 10 }).map((r) => ({
        ...r.person,
        matchedAlias: r.matchedAlias,
      }));
      return NextResponse.json({ people: results });
    }

    // Public roster only (never includes link edges)
    return NextResponse.json({ people });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load people";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
