import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getAdminSlug, getAdminStartupError } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Operations",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function SecretAdminPage({
  params,
}: {
  params: Promise<{ adminSlug: string }>;
}) {
  const { adminSlug } = await params;

  const startupError = getAdminStartupError();
  if (startupError) {
    const configuredSlug =
      process.env.ADMIN_PATH?.trim().replace(/^\/+|\/+$/g, "") ?? "";
    if (!configuredSlug || adminSlug !== configuredSlug) {
      notFound();
    }
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg p-6 text-ink">
        <div className="ticket-card max-w-md rounded-2xl p-6 text-center">
          <h1 className="marquee-text text-2xl text-[var(--lobby)]">
            Admin Console Refused
          </h1>
          <p className="mt-2 text-sm text-ink-muted">{startupError}</p>
        </div>
      </main>
    );
  }

  const expectedSlug = getAdminSlug();
  if (!expectedSlug || adminSlug !== expectedSlug) {
    notFound();
  }

  return <AdminDashboard />;
}
