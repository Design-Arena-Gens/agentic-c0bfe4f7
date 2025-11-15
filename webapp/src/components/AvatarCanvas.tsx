"use client";

import React, { useEffect, useRef, useImperativeHandle, useState } from "react";
import { RealtimeAudioAnalyzer, AudioFeatures } from "@/lib/audioAnalyzer";

export type Emotions = {
  happy: number;
  sad: number;
  angry: number;
  surprised: number;
  neutral: number;
};

export type BackgroundOption =
  | { type: "color"; value: string }
  | { type: "gradient"; from: string; to: string }
  | { type: "image"; url: string };

export type CameraAngle = "front" | "threeQuarterLeft" | "threeQuarterRight" | "profileLeft" | "profileRight";

export type AvatarCanvasHandle = {
  attachAudioElement: (audio: HTMLAudioElement) => void;
  attachAudioBuffer: (buffer: AudioBuffer) => void;
  play: () => void;
  pause: () => void;
  startRecording: (mimeType?: string) => MediaRecorder | null;
  stopRecording: () => Promise<Blob>;
  setAvatarImage: (file: File | null) => void;
};

export type AvatarCanvasProps = {
  width?: number;
  height?: number;
  background: BackgroundOption;
  camera: CameraAngle;
  emotions: Emotions;
  showHands?: boolean;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const AvatarCanvas = React.forwardRef<AvatarCanvasHandle, AvatarCanvasProps>(
  ({ width = 960, height = 540, background, camera, emotions, showHands = true }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const audioElRef = useRef<HTMLAudioElement | null>(null);
    const audioBufferSrcRef = useRef<AudioBufferSourceNode | null>(null);
    const analyzerRef = useRef<RealtimeAudioAnalyzer | null>(null);
    const [features, setFeatures] = useState<AudioFeatures | null>(null);
    const [avatarImage, setAvatarImage] = useState<HTMLImageElement | null>(null);
    const [recording, setRecording] = useState<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);

    useEffect(() => {
      analyzerRef.current = new RealtimeAudioAnalyzer();
      return () => {
        try { audioBufferSrcRef.current?.stop(); } catch {}
        try { audioBufferSrcRef.current?.disconnect(); } catch {}
        try { analyzerRef.current = null; } catch {}
      };
    }, []);

    useImperativeHandle(ref, () => ({
      attachAudioElement: (audio) => {
        audioElRef.current = audio;
        const analyzer = analyzerRef.current!;
        analyzer.createSourceFromAudioElement(audio);
      },
      attachAudioBuffer: (buffer) => {
        const analyzer = analyzerRef.current!;
        if (audioBufferSrcRef.current) {
          try { audioBufferSrcRef.current.stop(); } catch {}
          try { audioBufferSrcRef.current.disconnect(); } catch {}
        }
        const src = analyzer.createSourceFromBuffer(buffer);
        audioBufferSrcRef.current = src;
      },
      play: () => {
        if (audioElRef.current) audioElRef.current.play();
        if (audioBufferSrcRef.current) {
          try { audioBufferSrcRef.current.start(); } catch {}
        }
      },
      pause: () => {
        if (audioElRef.current) audioElRef.current.pause();
        // BufferSourceNode cannot pause; ignore
      },
      startRecording: (mimeType?: string) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const stream = (canvas as HTMLCanvasElement).captureStream(60);
        const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        recordedChunksRef.current = [];
        mr.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        mr.start();
        setRecording(mr);
        return mr;
      },
      stopRecording: () => {
        return new Promise<Blob>((resolve) => {
          const mr = recording;
          if (!mr) return resolve(new Blob());
          mr.onstop = () => {
            const blob = new Blob(recordedChunksRef.current, { type: recordedChunksRef.current[0]?.type || "video/webm" });
            resolve(blob);
          };
          mr.stop();
          setRecording(null);
        });
      },
      setAvatarImage: (file) => {
        if (!file) { setAvatarImage(null); return; }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => setAvatarImage(img);
        img.src = url;
      },
    }));

    useEffect(() => {
      let raf = 0;
      const loop = () => {
        const analyzer = analyzerRef.current;
        if (analyzer) {
          setFeatures(analyzer.getFeatures());
        }
        draw();
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(raf);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [background, camera, emotions, avatarImage]);

    const drawBackground = (ctx: CanvasRenderingContext2D) => {
      if (background.type === "color") {
        ctx.fillStyle = background.value;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      } else if (background.type === "gradient") {
        const g = ctx.createLinearGradient(0, 0, ctx.canvas.width, ctx.canvas.height);
        g.addColorStop(0, background.from);
        g.addColorStop(1, background.to);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      } else if (background.type === "image") {
        // Draw as cover
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          const { width: cw, height: ch } = ctx.canvas;
          const ir = img.width / img.height;
          const cr = cw / ch;
          let dw = cw; let dh = ch; let dx = 0; let dy = 0;
          if (ir > cr) { // image wider
            dh = ch;
            dw = dh * ir;
            dx = (cw - dw) / 2;
          } else {
            dw = cw;
            dh = dw / ir;
            dy = (ch - dh) / 2;
          }
          ctx.drawImage(img, dx, dy, dw, dh);
        };
        img.src = background.url;
        // fallback color if not loaded yet
        ctx.fillStyle = "#0a0a0a";
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Prepare HD canvas
      const targetW = width;
      const targetH = height;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      // Clear and background
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawBackground(ctx);

      // Compute animation params
      const f: AudioFeatures = features ?? { rms: 0, peak: 0, zcr: 0, centroid: 0, vowelStrength: 0 };

      const time = performance.now() / 1000;

      // Head pose from camera + small idle motion
      let yaw = 0, pitch = 0; // radians
      switch (camera) {
        case "threeQuarterLeft": yaw = 0.35; break;
        case "threeQuarterRight": yaw = -0.35; break;
        case "profileLeft": yaw = 1.2; break;
        case "profileRight": yaw = -1.2; break;
      }
      pitch += Math.sin(time * 0.8) * 0.03;
      yaw += Math.sin(time * 0.6) * 0.02;

      // Emotion influence
      const e = emotions;
      const smile = clamp01(e.happy * 0.7 - e.sad * 0.2 - e.angry * 0.2 + f.rms * 0.1);
      const frown = clamp01(e.sad * 0.6 + e.angry * 0.4);
      const browUp = clamp01(e.surprised * 0.8 + f.vowelStrength * 0.2);
      const browDown = clamp01(e.angry * 0.7);

      // Mouth open driven by rms and vowelStrength
      const mouthOpen = clamp01(f.rms * 1.3 + f.vowelStrength * 0.5);
      const mouthWide = clamp01(f.vowelStrength * 0.8 + (1 - f.centroid) * 0.3);

      // Eye blink
      const blink = Math.max(0, Math.sin(time * 2.2 + Math.sin(time * 0.5)) * 0.5 + 0.5);
      const blinkAmount = blink > 0.85 ? (1 - blink) * 6 : 0; // quick blinks

      // Draw avatar (2D stylized)
      const cx = canvas.width / 2;
      const cy = canvas.height / 2 + 30;
      const headW = canvas.height * 0.45;
      const headH = canvas.height * 0.5;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(yaw * 0.1);

      // Neck
      ctx.fillStyle = "#CFA991";
      ctx.beginPath();
      ctx.ellipse(0, headH * 0.35, headW * 0.18, headH * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shoulders and simple torso
      if (showHands) {
        ctx.fillStyle = "#1f2937";
        ctx.beginPath();
        ctx.moveTo(-headW * 0.8, headH * 0.55);
        ctx.quadraticCurveTo(0, headH * 0.75, headW * 0.8, headH * 0.55);
        ctx.lineTo(headW * 0.8, headH * 0.95);
        ctx.lineTo(-headW * 0.8, headH * 0.95);
        ctx.closePath();
        ctx.fill();

        // Simple waving hand (left)
        const handY = headH * 0.65 + Math.sin(time * 2) * 8;
        ctx.fillStyle = "#CFA991";
        ctx.beginPath();
        ctx.ellipse(-headW * 0.6, handY, headW * 0.18, headW * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Head base
      ctx.fillStyle = "#E6BEA8";
      ctx.beginPath();
      ctx.ellipse(0, 0, headW * 0.5, headH * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // If user uploaded face, mask into circle
      if (avatarImage) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, headW * 0.5, headH * 0.55, 0, 0, Math.PI * 2);
        ctx.clip();
        const imgAR = avatarImage.width / avatarImage.height;
        const slotW = headW * 1.05;
        const slotH = headH * 1.1;
        let dw = slotW; let dh = slotH;
        if (imgAR > slotW / slotH) {
          dh = slotH;
          dw = dh * imgAR;
        } else {
          dw = slotW;
          dh = dw / imgAR;
        }
        ctx.drawImage(avatarImage, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }

      // Ears
      ctx.fillStyle = "#E6BEA8";
      ctx.beginPath();
      ctx.ellipse(-headW * 0.5, -headH * 0.05, headW * 0.08, headH * 0.12, 0, 0, Math.PI * 2);
      ctx.ellipse(headW * 0.5, -headH * 0.05, headW * 0.08, headH * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hair silhouette (simple)
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.ellipse(0, -headH * 0.1, headW * 0.55, headH * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Face skin on top to reveal hair border
      ctx.fillStyle = "#E6BEA8";
      ctx.beginPath();
      ctx.ellipse(0, 0, headW * 0.5, headH * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brows
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 4;
      const browY = -headH * 0.15 - browDown * 6 + browUp * 6;
      ctx.beginPath();
      ctx.moveTo(-headW * 0.25, browY);
      ctx.quadraticCurveTo(-headW * 0.1, browY - (frown * 10 - smile * 8), 0, browY - 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(headW * 0.25, browY);
      ctx.quadraticCurveTo(headW * 0.1, browY - (frown * 10 - smile * 8), 0, browY - 2);
      ctx.stroke();

      // Eyes
      const eyeOpen = clamp01(1 - blinkAmount);
      const eyeW = headW * 0.12;
      const eyeH = headH * 0.07 * eyeOpen;
      const eyeY = -headH * 0.05;
      const eyeX = headW * 0.2;
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.ellipse(-eyeX, eyeY, eyeW, Math.max(2, eyeH), 0, 0, Math.PI * 2);
      ctx.ellipse(eyeX, eyeY, eyeW, Math.max(2, eyeH), 0, 0, Math.PI * 2);
      ctx.fill();

      // Pupils with subtle saccades
      const pupilOffset = 6 + Math.sin(time * 1.7) * 2;
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath();
      ctx.ellipse(-eyeX + pupilOffset * Math.sin(time * 0.9 + 1), eyeY + pupilOffset * Math.cos(time * 0.7), 6, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(eyeX + pupilOffset * Math.sin(time * 0.9 + 1), eyeY + pupilOffset * Math.cos(time * 0.7), 6, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Nose
      ctx.strokeStyle = "#9a7f6b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -headH * 0.02);
      ctx.quadraticCurveTo(-6, headH * 0.12, 8, headH * 0.12);
      ctx.stroke();

      // Mouth
      const baseMouthY = headH * 0.16;
      const open = mouthOpen * headH * 0.12;
      const wide = mouthWide * headW * 0.25;
      const smileUp = smile * 10 - frown * 8;

      // Lip outline
      ctx.strokeStyle = "#7f1d1d";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-wide, baseMouthY - smileUp);
      ctx.quadraticCurveTo(0, baseMouthY + open * 0.2, wide, baseMouthY - smileUp);
      ctx.stroke();

      // Mouth cavity
      ctx.fillStyle = "#450a0a";
      ctx.beginPath();
      ctx.moveTo(-wide, baseMouthY - smileUp);
      ctx.quadraticCurveTo(0, baseMouthY + open * 0.8, wide, baseMouthY - smileUp);
      ctx.lineTo(wide, baseMouthY - smileUp + 2);
      ctx.quadraticCurveTo(0, baseMouthY - open * 0.2, -wide, baseMouthY - smileUp + 2);
      ctx.closePath();
      ctx.fill();

      // Teeth (upper)
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-wide * 0.8, baseMouthY - smileUp - 1, wide * 1.6, Math.max(0, open * 0.3));

      ctx.restore();
    };

    return (
      <canvas
        ref={canvasRef}
        className="w-full h-full rounded-xl bg-black/80"
        style={{ width: `${width}px`, height: `${height}px` }}
      />
    );
  }
);

AvatarCanvas.displayName = "AvatarCanvas";
