import { ControlsPanel } from "@/components/ControlsPanel";

export default function Home() {
  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-black to-zinc-900 text-zinc-100">
      <header className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded bg-zinc-800 grid place-items-center text-sm">AI</div>
          <div className="text-lg font-semibold">Lip Sync Avatar</div>
        </div>
        <div className="text-sm text-zinc-400">1080p export ? Real-time preview</div>
      </header>
      <main className="max-w-7xl mx-auto px-6 pb-12">
        <ControlsPanel />
      </main>
      <footer className="max-w-7xl mx-auto px-6 py-8 text-zinc-500 text-sm">
        Built for Vercel ? Works best on Chromium-based browsers
      </footer>
    </div>
  );
}
