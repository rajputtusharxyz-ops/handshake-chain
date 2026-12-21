"use client";

import { Camera, ExternalLink, X } from "lucide-react";
import type { Person } from "@/lib/types";
import { PortraitAvatar } from "./PortraitAvatar";

interface CreditsModalProps {
  open: boolean;
  onClose: () => void;
  people: Person[];
}

export function CreditsModal({ open, onClose, people }: CreditsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-title"
      onClick={onClose}
    >
      <div
        className="studio-card max-h-[86vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-6 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-[var(--accent)]" />
            <h2 id="credits-title" className="marquee-text text-xl">
              Photo Credits
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image credits"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--ticket-edge)] hover:bg-[var(--velvet-900)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="space-y-2.5">
          {people.map((person) => (
            <li
              key={person.id}
              className="flex items-start gap-3 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)]/60 p-3"
            >
              <PortraitAvatar person={person} size="sm" />
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-semibold text-[var(--foreground)]">
                  {person.name}
                </div>
                <div className="mt-0.5 text-[var(--muted)]">
                  {person.image_author || "Wikimedia Commons"} ·{" "}
                  {person.image_license || "Public domain"}
                </div>
                {person.image_source_page && person.image_url && (
                  <a
                    href={person.image_source_page}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-mono font-medium text-[var(--accent)] hover:underline"
                  >
                    Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
