"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useAytu } from "@/lib/store";
import { Header } from "@/components/aytu/Header";
import { Footer, TabNav, DesktopTabs } from "@/components/aytu/Chrome";
import { Communicator } from "@/components/aytu/communicator/Communicator";
import { SosBoard } from "@/components/aytu/communicator/SosBoard";
import { CalmCorner } from "@/components/aytu/communicator/CalmCorner";
import { Celebration } from "@/components/aytu/Celebration";
import { CardPlayer } from "@/components/aytu/CardPlayer";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/types";

// Heavy tabs load lazily (recharts / qrcode / dialogs) — keeps the first
// paint and dev-server memory lean.
const ParentMode = dynamic(() => import("@/components/aytu/parent/ParentMode").then((m) => m.ParentMode), {
  ssr: false,
  loading: () => <TabSkeleton />,
});
const ArCards = dynamic(() => import("@/components/aytu/arcards/ArCards").then((m) => m.ArCards), {
  ssr: false,
  loading: () => <TabSkeleton />,
});
const TtsLab = dynamic(() => import("@/components/aytu/ttslab/TtsLab").then((m) => m.TtsLab), {
  ssr: false,
  loading: () => <TabSkeleton />,
});
const Judges = dynamic(() => import("@/components/aytu/judges/Judges").then((m) => m.Judges), {
  ssr: false,
  loading: () => <TabSkeleton />,
});
const About = dynamic(() => import("@/components/aytu/about/About").then((m) => m.About), {
  ssr: false,
  loading: () => <TabSkeleton />,
});

function TabSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <Skeleton className="mb-4 h-8 w-64" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

/**
 * AYTU+ — trilingual AAC communicator (Qoldau Hackathon 2026)
 * Single-route app: Communicator | Parent | AR Cards | TTS Lab | About.
 * Deep links: ?card=..&say=..&lang=.. (AR card scan), ?share=CODE (specialist).
 */
export default function Home() {
  const { tab, loading, loadedAt, load, openCardPlayer, a11y } = useAytu();

  useEffect(() => {
    load();
  }, [load]);

  // deep-link handling (QR scan / share code)
  useEffect(() => {
    if (!loadedAt) return;
    const params = new URLSearchParams(window.location.search);
    const card = params.get("card");
    const say = params.get("say");
    const langParam = params.get("lang");
    if ((card || say) && window.location.pathname === "/") {
      openCardPlayer({
        symbolId: card ?? undefined,
        say: say ?? undefined,
        lang: (["kk", "ru", "uz"].includes(langParam ?? "") ? langParam : "kk") as Lang,
      });
    }
    const share = params.get("share");
    if (share) {
      // specialist opens a shared profile link — jump to the parent dashboard
      useAytu.getState().setTab("parent");
    }
    const tabParam = params.get("tab");
    if (tabParam && ["communicator", "parent", "arcards", "ttslab", "judges", "about"].includes(tabParam)) {
      useAytu.getState().setTab(tabParam as never);
    }
  }, [loadedAt, openCardPlayer]);

  return (
    <div
      className={cn(
        "flex min-h-screen flex-col bg-background",
        a11y.highContrast && "aytu-hc",
        a11y.reducedMotion && "aytu-rm"
      )}
    >
      <Header />
      <DesktopTabs />

      <main className="flex min-h-0 flex-1 flex-col">
        {loading && !loadedAt ? (
          <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
            <div className="mb-4 flex gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-24 rounded-full" />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {Array.from({ length: 18 }).map((_, i) => (
                <Skeleton key={i} className="h-28 rounded-2xl" />
              ))}
            </div>
          </div>
        ) : (
          <>
            {tab === "communicator" && <Communicator />}
            {tab === "parent" && <ParentMode />}
            {tab === "arcards" && <ArCards />}
            {tab === "ttslab" && <TtsLab />}
            {tab === "judges" && <Judges />}
            {tab === "about" && <About />}
          </>
        )}
      </main>

      <Footer />
      <TabNav />
      <CardPlayer />
      <SosBoard />
      <CalmCorner />
      <Celebration />
    </div>
  );
}
