import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { jobDir } from "@/lib/jobs";

export const dynamic = "force-dynamic";

/**
 * data/jobs/<id>/preview.mp4 dosyasını video/mp4 olarak stream eder.
 * HTTP Range destekler (video elementinde sarma çalışsın diye): Range varsa
 * 206 + Content-Range döner. Dosya yoksa 404.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Path traversal koruması: id bir klasör adıdır, ayraç/".." içeremez.
  if (!id || id.includes("/") || id.includes("\\") || id.includes("..")) {
    return Response.json({ error: "Geçersiz iş kimliği." }, { status: 400 });
  }

  const filePath = path.join(jobDir(id), "preview.mp4");
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return Response.json({ error: "Önizleme henüz yok." }, { status: 404 });
  }
  const size = stat.size;

  const baseHeaders: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    const start = match?.[1] ? Number(match[1]) : 0;
    const end = match?.[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (!match || Number.isNaN(start) || start > end || start >= size) {
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, "Content-Range": `bytes */${size}` },
      });
    }
    const stream = Readable.toWeb(
      fs.createReadStream(filePath, { start, end })
    ) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }

  const stream = Readable.toWeb(fs.createReadStream(filePath)) as ReadableStream;
  return new Response(stream, {
    status: 200,
    headers: { ...baseHeaders, "Content-Length": String(size) },
  });
}
