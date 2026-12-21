import { NextResponse } from "next/server";
import {
  addCustomChannel,
  ChannelConflictError,
  ChannelValidationError,
  listChannels,
} from "@/lib/channels";

export const dynamic = "force-dynamic";

/** Yerleşik + özel kanalların birleşik listesi (yerleşikler builtin: true). */
export async function GET() {
  return NextResponse.json({ channels: listChannels() });
}

/** Yeni özel kanal ekler. Ad ve niş zorunlu; id slug'dan üretilir, çakışmada 409. */
export async function POST(request: Request) {
  let body: {
    name?: string;
    niche?: string;
    narrationStyle?: string;
    visualStyle?: string;
    language?: string;
    voiceId?: string;
    cta?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  try {
    const channel = addCustomChannel(body);
    return NextResponse.json({ channel: { ...channel, builtin: false } }, { status: 201 });
  } catch (err) {
    if (err instanceof ChannelConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof ChannelValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
