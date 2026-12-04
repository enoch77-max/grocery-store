"use client";

import { useEffect } from "react";
import { recordRecentlyViewed } from "@/features/recently-viewed/storage";

/**
 * Fire-and-forget view tracker. Renders nothing; exists so a server-rendered
 * product page can stay fully static while still feeding local browse history.
 */
export function TrackRecentlyViewed({ slug }: { slug: string }) {
  useEffect(() => {
    recordRecentlyViewed(slug);
  }, [slug]);

  return null;
}
