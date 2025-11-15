import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge"; // fast startup

export async function POST(req: NextRequest) {
  try {
    const { text, voiceId } = await req.json();
    if (!text || typeof text !== "string") {
      return new NextResponse("Missing text", { status: 400 });
    }
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return new NextResponse("ELEVENLABS_API_KEY not set", { status: 503 });
    }
    const vId = voiceId || process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM"; // Rachel

    const url = `https://api.elevenlabs.io/v1/text-to-speech/${vId}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.4, similarity_boost: 0.7 },
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      return new NextResponse(`TTS error: ${txt}`, { status: 500 });
    }
    const arr = await res.arrayBuffer();
    return new NextResponse(arr, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  } catch (e: any) {
    return new NextResponse(`Bad request: ${e?.message || "unknown"}`, { status: 400 });
  }
}
