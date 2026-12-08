import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/adminAuth";

export const runtime = "nodejs";

/**
 * GET /api/admin/storage/size?url=...
 * Zwraca Content-Length pliku (HEAD), żeby w adminie pokazać rozmiar.
 */
export async function GET(req: Request) {
  try {
    assertAdmin(req);

    const { searchParams } = new URL(req.url);
    const url = searchParams.get("url")?.trim();

    if (!url) {
      return NextResponse.json({ error: "url is required" }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return NextResponse.json({ error: "Invalid url" }, { status: 400 });
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "Invalid protocol" }, { status: 400 });
    }

    const head = await fetch(url, { method: "HEAD", redirect: "follow" });
    if (!head.ok) {
      // Niektóre CDN nie lubią HEAD — spróbuj Range GET
      const ranged = await fetch(url, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        redirect: "follow",
      });
      const len =
        ranged.headers.get("content-range")?.split("/")[1] ||
        ranged.headers.get("content-length");
      if (!ranged.ok && ranged.status !== 206) {
        return NextResponse.json(
          { error: "Failed to read file size", status: ranged.status },
          { status: 502 }
        );
      }
      const bytes = len ? Number(len) : null;
      return NextResponse.json({
        bytes: Number.isFinite(bytes) ? bytes : null,
      });
    }

    const contentLength = head.headers.get("content-length");
    const bytes = contentLength ? Number(contentLength) : null;

    return NextResponse.json({
      bytes: Number.isFinite(bytes) ? bytes : null,
      contentType: head.headers.get("content-type"),
    });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("storage size error:", error);
    return NextResponse.json(
      { error: "Failed to read file size" },
      { status: 500 }
    );
  }
}
