import { HandshakeGame } from "@/components/HandshakeGame";
import { getAllPeople } from "@/lib/db";
import { getPuzzleForDate } from "@/lib/puzzle-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [puzzle, people] = await Promise.all([
    getPuzzleForDate(),
    getAllPeople(),
  ]);

  return <HandshakeGame initialPuzzle={puzzle} initialPeople={people} />;
}
