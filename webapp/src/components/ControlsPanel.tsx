"use client";

import React, { useEffect, useRef, useState } from "react";
import { AvatarCanvas, AvatarCanvasHandle, BackgroundOption, CameraAngle, Emotions } from "./AvatarCanvas";
import { FFmpeg } from "@ffmpeg/ffmpeg";

const DEFAULT_EMOTIONS: Emotions = { happy: 0.3, sad: 0.0, angry: 0.0, surprised: 0.2, neutral: 0.5 };

const DownloadButton: React.FC<{ blob: Blob | null; filename: string; label: string }> = ({ blob, filename, label }) => {
  if (!blob) return (
    <button disabled className="px-3 py-2 rounded bg-zinc-800 text-zinc-500">{label}</button>
  );
  return (
    <a
      href={URL.createObjectURL(blob)}
      download={filename}
      className="px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white"
    >{label}</a>
  );
};

export const ControlsPanel: React.FC = () => {
  const canvasRef = useRef<AvatarCanvasHandle | null>(null);
  const [emotions, setEmotions] = useState<Emotions>(DEFAULT_EMOTIONS);
  const [camera, setCamera] = useState<CameraAngle>("front");
  const [background, setBackground] = useState<BackgroundOption>({ type: "gradient", from: "#0f172a", to: "#171717" });
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [mp4Blob, setMp4Blob] = useState<Blob | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [ttsText, setTtsText] = useState("Hello! This is a demo of a lip sync avatar with emotions and movement.");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  useEffect(() => {
    if (canvasRef.current && audioElement) {
      canvasRef.current.attachAudioElement(audioElement);
    }
  }, [audioElement]);

  const handleAudioUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.crossOrigin = "anonymous";
    setAudioElement(audio);
  };

  const handleVideoUpload = async (file: File) => {
    // Extract audio track by playing video element; also okay to analyze video audio via element
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.src = url;
    video.crossOrigin = "anonymous";
    video.muted = false;
    const audio = new Audio();
    // Some browsers allow captureStream
    const canCapture = (video as any).captureStream;
    if (canCapture) {
      await video.play();
      const stream = (video as any).captureStream();
      // Attach to audio element for analysis by connecting through MediaElementSource of video directly in canvas component if needed; fallback: create new audio with same src
      const al = new Audio(url);
      al.crossOrigin = "anonymous";
      setAudioElement(al);
    } else {
      const al = new Audio(url);
      al.crossOrigin = "anonymous";
      setAudioElement(al);
    }
  };

  const handleTts = async () => {
    setRecordingBlob(null);
    setMp4Blob(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: ttsText })
      });
      if (!res.ok) throw new Error("TTS unavailable");
      const arr = await res.arrayBuffer();
      const blob = new Blob([arr], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.crossOrigin = "anonymous";
      setAudioElement(audio);
    } catch {
      // Fallback: simple beep speech via Oscillator? Not useful. Inform user via demo tone.
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = 220;
      gain.gain.value = 0.0001;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      setTimeout(() => { osc.stop(); }, 300);
      alert("TTS not configured. Upload audio or set ELEVENLABS_API_KEY in deployment.");
    }
  };

  const onPlay = async () => {
    if (!canvasRef.current) return;
    if (audioElement) {
      await audioElement.play().catch(() => {});
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const onPause = () => {
    if (!canvasRef.current) return;
    if (audioElement) audioElement.pause();
    setIsPlaying(false);
  };

  const onRegenerate = () => {
    if (avatarFile && canvasRef.current) canvasRef.current.setAvatarImage(avatarFile);
  };

  const startRecording = () => {
    if (!canvasRef.current) return;
    setRecordingBlob(null);
    setMp4Blob(null);
    const mr = canvasRef.current.startRecording("video/webm;codecs=vp9");
    if (mr && audioElement) {
      // Mix in audio by combining streams is complex; simplest: export silent video for now. Users can mux externally or we can try ffmpeg.wasm mux if needed.
    }
  };

  const stopRecording = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasRef.current.stopRecording();
    setRecordingBlob(blob);
  };

  const convertToMp4 = async () => {
    if (!recordingBlob) return;
    setIsConverting(true);
    try {
      const ffmpeg = new FFmpeg();
      await ffmpeg.load();
      await ffmpeg.writeFile("input.webm", new Uint8Array(await recordingBlob.arrayBuffer()));
      await ffmpeg.exec(["-i", "input.webm", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "output.mp4"]);
      const file = await ffmpeg.readFile("output.mp4");
      const u8 = file as Uint8Array;
      const ab = new ArrayBuffer(u8.byteLength);
      new Uint8Array(ab).set(u8);
      const mp4 = new Blob([ab], { type: "video/mp4" });
      setMp4Blob(mp4);
    } catch (e) {
      console.error(e);
      alert("MP4 conversion failed. Use WebM instead.");
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 w-full">
      <div className="lg:col-span-2 bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 space-y-6">
        <div>
          <h3 className="text-zinc-100 font-semibold mb-2">Audio Source</h3>
          <div className="space-y-2">
            <textarea
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              className="w-full h-24 rounded bg-zinc-800 text-zinc-200 p-2 outline-none border border-zinc-700 focus:border-zinc-500"
              placeholder="Enter text for TTS (requires ELEVENLABS_API_KEY)"
            />
            <div className="flex gap-2">
              <button onClick={handleTts} className="px-3 py-2 rounded bg-indigo-600 hover:bg-indigo-500 text-white">Generate TTS</button>
              <label className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200 cursor-pointer">
                Upload Audio
                <input type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files && handleAudioUpload(e.target.files[0])} />
              </label>
              <label className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200 cursor-pointer">
                Upload Video
                <input type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files && handleVideoUpload(e.target.files[0])} />
              </label>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-zinc-100 font-semibold mb-2">Avatar</h3>
          <div className="flex items-center gap-3">
            <label className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200 cursor-pointer">
              Upload Face Image
              <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setAvatarFile(f);
                canvasRef.current?.setAvatarImage(f ?? null);
              }} />
            </label>
            <button className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200" onClick={() => { setAvatarFile(null); canvasRef.current?.setAvatarImage(null); }}>Use Default Avatar</button>
          </div>
        </div>

        <div>
          <h3 className="text-zinc-100 font-semibold mb-2">Emotions</h3>
          <div className="space-y-3">
            {([
              ["happy", "Happy"],
              ["sad", "Sad"],
              ["angry", "Angry"],
              ["surprised", "Surprised"],
              ["neutral", "Neutral"],
            ] as const).map(([key, label]) => (
              <div key={key} className="flex items-center gap-3">
                <div className="w-24 text-zinc-300">{label}</div>
                <input type="range" min={0} max={1} step={0.01} value={(emotions as any)[key]}
                       onChange={(e) => setEmotions((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                       className="flex-1" />
                <div className="w-10 text-right text-zinc-400 text-sm">{(emotions as any)[key].toFixed(2)}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-zinc-100 font-semibold mb-2">Camera & Background</h3>
          <div className="space-y-3">
            <select value={camera} onChange={(e) => setCamera(e.target.value as CameraAngle)} className="w-full rounded bg-zinc-800 border border-zinc-700 text-zinc-200 px-2 py-2">
              <option value="front">Front</option>
              <option value="threeQuarterLeft">3/4 Left</option>
              <option value="threeQuarterRight">3/4 Right</option>
              <option value="profileLeft">Profile Left</option>
              <option value="profileRight">Profile Right</option>
            </select>

            <div className="flex gap-2">
              <button className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200" onClick={() => setBackground({ type: "gradient", from: "#0f172a", to: "#171717" })}>Gradient</button>
              <button className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200" onClick={() => setBackground({ type: "color", value: "#0b0b0b" })}>Color</button>
              <button className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200" onClick={() => {
                const url = prompt("Background image URL");
                if (url) setBackground({ type: "image", url });
              }}>Image URL</button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {!isPlaying ? (
            <button onClick={onPlay} className="px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white">Play</button>
          ) : (
            <button onClick={onPause} className="px-3 py-2 rounded bg-amber-600 hover:bg-amber-500 text-white">Pause</button>
          )}
          <button onClick={onRegenerate} className="px-3 py-2 rounded bg-zinc-800 border border-zinc-700 text-zinc-200">Regenerate</button>

          <button onClick={startRecording} className="px-3 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white">Start Recording</button>
          <button onClick={stopRecording} className="px-3 py-2 rounded bg-blue-800 hover:bg-blue-700 text-white">Stop Recording</button>

          <DownloadButton blob={recordingBlob} filename="avatar.webm" label="Download WebM (1080p)" />
          <button disabled={!recordingBlob || isConverting} onClick={convertToMp4} className="px-3 py-2 rounded bg-purple-600 disabled:bg-purple-900 text-white">{isConverting ? "Converting..." : "Convert to MP4"}</button>
          <DownloadButton blob={mp4Blob} filename="avatar.mp4" label="Download MP4" />
        </div>
      </div>

      <div className="lg:col-span-3 bg-zinc-900/60 border border-zinc-800 rounded-xl p-3">
        <div className="text-zinc-400 text-sm mb-2">Real-time Preview</div>
        <div className="w-full aspect-video">
          <AvatarCanvas ref={canvasRef} width={1920} height={1080} background={background} camera={camera} emotions={emotions} />
        </div>
      </div>
    </div>
  );
};
