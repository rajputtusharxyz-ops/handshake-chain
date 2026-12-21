"use client";

import Image from "next/image";
import { useState } from "react";
import type { Person } from "@/lib/types";

export type PortraitTone =
  | "default"
  | "accent"
  | "success"
  | "active"
  | "danger";

interface PortraitAvatarProps {
  person: Pick<Person, "id" | "name" | "image_url">;
  size?: "sm" | "md" | "lg" | "xl" | "poster" | "tile";
  eager?: boolean;
  className?: string;
  ringTone?: PortraitTone;
  ripple?: boolean;
  mutedFallback?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<PortraitAvatarProps["size"]>, string> = {
  sm: "w-11 h-12 text-xs",
  md: "w-14 h-16 text-base",
  tile: "w-full aspect-square text-base sm:text-xl",
  lg: "w-[clamp(5.25rem,22vw,7rem)] h-[clamp(6.25rem,26vw,8rem)] text-2xl",
  xl: "w-[clamp(6.5rem,26vw,9rem)] h-[clamp(8rem,32vw,11rem)] text-3xl",
  poster: "w-[clamp(6.75rem,31vw,10rem)] h-[clamp(8.25rem,38vw,12rem)] md:w-[200px] md:h-[240px] text-2xl sm:text-3xl",
};

const IMAGE_DIMS: Record<
  NonNullable<PortraitAvatarProps["size"]>,
  { w: number; h: number; sizes: string }
> = {
  sm: { w: 48, h: 52, sizes: "48px" },
  md: { w: 64, h: 72, sizes: "64px" },
  tile: { w: 180, h: 180, sizes: "(max-width: 640px) 22vw, 170px" },
  lg: { w: 120, h: 140, sizes: "(max-width: 640px) 25vw, 112px" },
  xl: { w: 160, h: 192, sizes: "(max-width: 640px) 28vw, 144px" },
  poster: { w: 200, h: 240, sizes: "(max-width: 768px) 34vw, 200px" },
};

const RING_CLASSES: Record<PortraitTone, string> = {
  default: "ring-1 ring-[var(--ticket-edge)]",
  accent: "ring-2 ring-[var(--accent)]",
  success: "ring-2 ring-[var(--reel)]",
  active: "ring-2 ring-[var(--accent)] shadow-[0_0_24px_rgba(234,179,8,0.32)]",
  danger: "ring-2 ring-[var(--lobby)]",
};

const AVATAR_PALETTES = [
  "bg-indigo-950 text-indigo-100",
  "bg-emerald-950 text-emerald-100",
  "bg-slate-900 text-slate-100",
  "bg-rose-950 text-rose-100",
  "bg-zinc-900 text-zinc-100",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getPaletteIndex(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_PALETTES.length;
}

export function PortraitAvatar({
  person,
  size = "lg",
  eager = false,
  className = "",
  ringTone = "default",
  ripple = false,
  mutedFallback = false,
}: PortraitAvatarProps) {
  const [failed, setFailed] = useState(false);
  const showFallback = failed || !person.image_url;
  const initials = getInitials(person.name);
  const paletteClass = mutedFallback
    ? "bg-[var(--velvet-900)] text-[var(--muted)]"
    : AVATAR_PALETTES[getPaletteIndex(person.id)];
  const dims = IMAGE_DIMS[size];

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl bg-[var(--velvet-900)] transition-all duration-300 ${SIZE_CLASSES[size]} ${RING_CLASSES[ringTone]} ${ripple ? "animate-hc-ripple" : ""} ${className}`}
    >
      {showFallback ? (
        <div
          role="img"
          aria-label={`Initials monogram for ${person.name}`}
          className={`flex h-full w-full items-center justify-center font-display font-bold tracking-tight select-none ${paletteClass}`}
        >
          {initials}
        </div>
      ) : (
        <Image
          src={person.image_url}
          alt={`Portrait of ${person.name}`}
          width={dims.w}
          height={dims.h}
          sizes={dims.sizes}
          loading={eager ? "eager" : "lazy"}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      )}
    </div>
  );
}
