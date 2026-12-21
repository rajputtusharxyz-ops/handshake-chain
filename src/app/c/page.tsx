import type { Metadata } from "next";
import Link from "next/link";

interface ChallengePageProps {
  searchParams: Promise<{ d?: string; s?: string }>;
}

export async function generateMetadata({
  searchParams,
}: ChallengePageProps): Promise<Metadata> {
  const params = await searchParams;
  const d = params.d ?? "";
  const s = params.s ?? "100";
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://handshakechain.app";
  const ogUrl = `${baseUrl}/api/og?d=${encodeURIComponent(d)}&s=${encodeURIComponent(s)}`;

  return {
    title: `Can you beat ${s}? · Handshake Chain`,
    description: `Someone scored ${s}/100 on Handshake Chain. Connect the two figures in fewer links.`,
    openGraph: {
      title: `Can you beat ${s}? · Handshake Chain`,
      description: `Someone scored ${s}/100 on Handshake Chain. Think you can beat them?`,
      images: [{ url: ogUrl, width: 1080, height: 1350 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `Can you beat ${s}? · Handshake Chain`,
      images: [ogUrl],
    },
  };
}

export default async function ChallengePage({
  searchParams,
}: ChallengePageProps) {
  const params = await searchParams;
  const s = params.s ?? "100";

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-[var(--background)] px-4 text-center text-[var(--foreground)]">
      <div className="studio-card w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="font-mono text-xs font-bold tracking-widest text-[var(--ticket-accent)] uppercase">
          Handshake Chain Challenge
        </div>
        <h1 className="marquee-text mt-3 text-4xl sm:text-5xl">
          Can you beat {s}?
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Connect today&apos;s two figures through real documented meetings.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-bold text-[#181410] transition hover:brightness-95"
        >
          Play Today&apos;s Chain
        </Link>
      </div>
    </main>
  );
}
