import { NextRequest } from "next/server";
import { getAudioStream } from "@/app/lib/bili";

export const dynamic = "force-dynamic";

const AUDIO_PROXY_HEADERS = {
  Referer: "https://www.bilibili.com/",
  Origin: "https://www.bilibili.com",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
};

function pickHeader(
  source: Headers,
  name: string
): string | null {
  return source.get(name);
}

async function fetchUpstreamAudio(urls: string[], range: string | null) {
  let lastError: string | null = null;

  for (const url of urls) {
    try {
      const headers = new Headers(AUDIO_PROXY_HEADERS);
      if (range) headers.set("Range", range);

      const upstream = await fetch(url, {
        headers,
        cache: "no-store",
      });

      if (upstream.ok || upstream.status === 206) {
        return upstream;
      }

      lastError = `upstream audio request failed: ${upstream.status}`;
    } catch (err) {
      lastError = String(err);
    }
  }

  throw new Error(lastError ?? "no upstream audio source available");
}

export async function GET(req: NextRequest) {
  const bvid = req.nextUrl.searchParams.get("bvid")?.trim();

  if (!bvid) {
    return Response.json({ error: "bvid is required" }, { status: 400 });
  }

  try {
    const stream = await getAudioStream(bvid);
    const upstream = await fetchUpstreamAudio(
      [stream.audioUrl, ...stream.backupUrls],
      req.headers.get("range")
    );

    const headers = new Headers();
    const contentType =
      pickHeader(upstream.headers, "content-type") ||
      stream.mimeType ||
      "audio/mp4";
    headers.set("Content-Type", contentType);

    const contentLength = pickHeader(upstream.headers, "content-length");
    if (contentLength) headers.set("Content-Length", contentLength);

    const contentRange = pickHeader(upstream.headers, "content-range");
    if (contentRange) headers.set("Content-Range", contentRange);

    const acceptRanges = pickHeader(upstream.headers, "accept-ranges");
    headers.set("Accept-Ranges", acceptRanges || "bytes");
    headers.set("Cache-Control", "no-store");

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch (err) {
    return Response.json(
      { error: String(err), bvid },
      { status: 502 }
    );
  }
}
