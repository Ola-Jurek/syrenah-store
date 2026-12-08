"use client";

import { useEffect, useState } from "react";
import { formatBytes, isHeavyImage } from "@/lib/format-bytes";
import { getAdminToken } from "@/lib/adminToken";

type Props = {
  url: string | null | undefined;
  className?: string;
};

type SizeState =
  | { status: "idle" | "loading" }
  | { status: "ok"; bytes: number }
  | { status: "error" };

export function ImageFileSize({ url, className = "" }: Props) {
  const [state, setState] = useState<SizeState>({ status: "idle" });

  useEffect(() => {
    if (!url?.trim()) {
      setState({ status: "idle" });
      return;
    }

    let cancelled = false;
    const token = getAdminToken();
    if (!token) {
      setState({ status: "error" });
      return;
    }

    setState({ status: "loading" });

    async function load() {
      try {
        const res = await fetch(
          `/api/admin/storage/size?url=${encodeURIComponent(url!)}`,
          { headers: { "x-admin-token": token! } }
        );
        if (!res.ok) throw new Error("size fetch failed");
        const data = (await res.json()) as { bytes: number | null };
        if (cancelled) return;
        if (data.bytes == null || !Number.isFinite(data.bytes)) {
          setState({ status: "error" });
          return;
        }
        setState({ status: "ok", bytes: data.bytes });
      } catch {
        if (!cancelled) setState({ status: "error" });
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!url?.trim() || state.status === "idle") return null;

  if (state.status === "loading") {
    return (
      <p className={`text-xs text-black/40 ${className}`}>Rozmiar…</p>
    );
  }

  if (state.status === "error") {
    return (
      <p className={`text-xs text-black/40 ${className}`}>
        Rozmiar niedostępny
      </p>
    );
  }

  const heavy = isHeavyImage(state.bytes);

  return (
    <p
      className={`text-xs ${
        heavy ? "font-medium text-red-700" : "text-black/50"
      } ${className}`}
    >
      {formatBytes(state.bytes)}
      {heavy ? " — za duże, warto skompresować" : ""}
    </p>
  );
}
