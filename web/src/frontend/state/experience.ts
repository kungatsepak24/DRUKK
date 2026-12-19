"use client";

import { create } from "zustand";
import { OPENING_KEY } from "@/shared/opening";

export { OPENING_KEY };

type ExperienceState = {
  /** the silk opening has finished (or was skipped for this visit) */
  openingDone: boolean;
  setOpeningDone: () => void;
  /** the visitor has started rolling the silk away — the film beneath starts playing */
  unveiling: boolean;
  setUnveiling: () => void;
  /** device tier for 3D quality: 0 = still images, 1 = light, 2 = full */
  tier: 0 | 1 | 2;
  setTier: (t: 0 | 1 | 2) => void;
};

export const useExperience = create<ExperienceState>((set) => ({
  openingDone: false,
  setOpeningDone: () => set({ openingDone: true, unveiling: true }),
  unveiling: false,
  setUnveiling: () => set({ unveiling: true }),
  tier: 2,
  setTier: (tier) => set({ tier }),
}));


export function detectTier(): 0 | 1 | 2 {
  if (typeof window === "undefined") return 2;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  if (cores <= 4 || mem <= 3) return 1;
  if (small && cores <= 6) return 1;
  return 2;
}
