"use client";

import { useEffect, useState } from "react";
import { useVerbStore } from "@/stores/verbStore";

/**
 * Completed verb packs, or null until the persisted store has loaded on the client (so the static HTML and the first
 * client render agree, and "next pack" doesn't flash on pack 1).
 */
export function useCompletedPacks(): readonly string[] | null {
  const completed = useVerbStore((s) => s.completedPacks);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useVerbStore.persist.rehydrate()).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return ready ? completed : null;
}
