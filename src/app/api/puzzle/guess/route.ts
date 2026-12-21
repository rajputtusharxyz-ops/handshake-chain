import { NextRequest, NextResponse } from "next/server";
import {
  getAllLinks,
  getAllPeople,
  getHideUnverifiedSetting,
} from "@/lib/db";
import { buildCastForNode, findLinkBetween } from "@/lib/graph";
import { getEffectiveTodayIST, getPuzzleForDate } from "@/lib/puzzle-service";
import type { GuessApiResponse } from "@/lib/types";

interface GuessBody {
  date?: string;
  currentPersonId?: string;
  guessedPersonId?: string;
  chainIds?: string[];
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as GuessBody;
    const { effectiveTodayIST } = await getEffectiveTodayIST();
    const date = body.date || effectiveTodayIST;
    const currentPersonId = body.currentPersonId?.trim();
    const guessedPersonId = body.guessedPersonId?.trim();
    const chainIds = Array.isArray(body.chainIds) ? body.chainIds : [];

    if (!currentPersonId || !guessedPersonId) {
      return NextResponse.json(
        { error: "Missing currentPersonId or guessedPersonId." },
        { status: 400 }
      );
    }

    if (date > effectiveTodayIST) {
      return NextResponse.json(
        { error: "This puzzle is still locked." },
        { status: 403 }
      );
    }

    if (currentPersonId === guessedPersonId) {
      return NextResponse.json<GuessApiResponse>({
        valid: false,
        alreadyVisited: true,
        won: false,
        message: "Pick someone else to continue the chain.",
      });
    }

    if (chainIds.includes(guessedPersonId)) {
      return NextResponse.json<GuessApiResponse>({
        valid: false,
        alreadyVisited: true,
        won: false,
        message: "That person is already in your chain.",
      });
    }

    const [puzzle, people, links, hideUnverified] = await Promise.all([
      getPuzzleForDate(date),
      getAllPeople(),
      getAllLinks(),
      getHideUnverifiedSetting(),
    ]);

    if (!puzzle) {
      return NextResponse.json(
        { error: "Active daily puzzle not found." },
        { status: 404 }
      );
    }

    const peopleById = new Map(people.map((p) => [p.id, p]));
    const fromPerson = peopleById.get(currentPersonId);
    const toPerson = peopleById.get(guessedPersonId);

    if (!fromPerson || !toPerson) {
      return NextResponse.json<GuessApiResponse>({
        valid: false,
        won: false,
        message: "Person not found in archive.",
      });
    }

    const includeUnverified = !hideUnverified;
    const match = findLinkBetween(currentPersonId, guessedPersonId, links, {
      includeUnverified,
    });

    if (!match) {
      return NextResponse.json<GuessApiResponse>({
        valid: false,
        won: false,
        message: `No verified handshake between ${fromPerson.name} and ${toPerson.name}.`,
      });
    }

    const won = guessedPersonId === puzzle.personB.id;
    const updatedChainIds = chainIds.includes(currentPersonId)
      ? [...chainIds, guessedPersonId]
      : [currentPersonId, guessedPersonId];

    // Rebuild the next cast on the server after every correct pick
    const nextCast = won
      ? []
      : buildCastForNode(
          guessedPersonId,
          puzzle.personB.id,
          updatedChainIds,
          people,
          links,
          { includeUnverified, maxCast: 18 }
        );

    return NextResponse.json<GuessApiResponse>({
      valid: true,
      won,
      message: won
        ? puzzle.completionMessage
        : `Verified: ${fromPerson.name} and ${toPerson.name}.`,
      link: {
        linkId: match.id,
        fromPerson,
        toPerson,
        note: match.note,
        nature: match.nature ?? "Documented connection",
        year: match.year,
        sourceUrl: match.source_url,
        verified: match.verified,
      },
      nextCast,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to verify guess";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
