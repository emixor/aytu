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
import { EmergencySheet } from "@/components/aytu/parent/EmergencySheet";
import { cleanupPrint, preparePrint, printScopeFromHash } from "@/lib/print";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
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
 * Deep links: ?card=..&say=..&lang=.. (AR card scan), ?share=CODE (specialist),
 * ?emergency=CODE (public emergency card view — QR scan from child's clothing).
 */
export default function Home() {
  const { tab, loading, loadedAt, load, openCardPlayer, a11y, lang, lastSpoken, selected } = useAytu();

  useEffect(() => {
    load();
  }, [load]);

  // ---- print scope: survive renderer re-navigation via URL hash ----
  // preparePrint also clones the print target so PDF renderers that
  // re-navigate still print ONLY the feature's content. Re-runs when the
  // active tab loads: on a fresh load with #print-… in the URL the target
  // (e.g. .aytu-portfolio-print inside the parent tab) mounts AFTER this
  // effect first runs — the re-sync clones it once it exists. The effect
  // cleanup only removes the listener: re-runs (tab switches) must never
  // strip a live print state (fresh-load deeplinks would self-cancel).
  useEffect(() => {
    const sync = () => {
      const scope = printScopeFromHash();
      if (scope) {
        preparePrint(scope);
      } else if (!(typeof window.matchMedia === "function" && window.matchMedia("print").matches)) {
        // hash cleared → drop the print state, but never mid-preview
        cleanupPrint();
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [tab, loadedAt]);

  // deep-link handling (QR scan / share code / emergency)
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

  // ---- a11y runtime application: text size + UI zoom on <html> ----
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${Math.round(16 * (a11y.textScale || 1))}px`;
    root.style.setProperty("--aytu-zoom", String(a11y.uiZoom || 1));
    // zoom via CSS zoom property (supported Chrome/Edge/Safari 100+, FF 126+)
    (root.style as CSSStyleDeclaration & { zoom?: string }).zoom = String(a11y.uiZoom || 1);
  }, [a11y.textScale, a11y.uiZoom]);

  // announce phrase changes for screen-reader users
  const srAnnouncement = a11y.screenReader
    ? selected.length
      ? `${selected.length} · ${selected.map((s) => s.labelKk || s.labelRu || s.labelUz).slice(-3).join(", ")}`
      : ""
    : "";

  return (
    <div
      className={cn(
        "aytu-app-root flex min-h-screen flex-col bg-background",
        a11y.highContrast && "aytu-hc",
        a11y.reducedMotion && "aytu-rm",
        a11y.simpleMode && "aytu-simple",
        a11y.colorBlind === "protanopia" && "aytu-cb-protanopia",
        a11y.colorBlind === "deuteranopia" && "aytu-cb-deuteranopia",
        a11y.colorBlind === "tritanopia" && "aytu-cb-tritanopia"
      )}
    >
      {/* colorblind emulation filters (Viénot/Brettel matrices, as in DevTools) */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden focusable="false">
        <defs>
          <filter id="aytu-cb-protan">
            <feColorMatrix
              type="matrix"
              values="0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0"
            />
          </filter>
          <filter id="aytu-cb-deutan">
            <feColorMatrix
              type="matrix"
              values="0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0"
            />
          </filter>
          <filter id="aytu-cb-tritan">
            <feColorMatrix
              type="matrix"
              values="0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0"
            />
          </filter>
        </defs>
      </svg>

      {a11y.screenReader && (
        <a href="#main-content" className="aytu-skip-link">
          {t(lang, "tabCommunicator")} →
        </a>
      )}

      {/* screen-reader live region: announces selections & spoken phrases */}
      <div aria-live="polite" role="status" className="sr-only">
        {srAnnouncement}
        {lastSpoken ? ` → ${lastSpoken.text}` : ""}
      </div>

      <Header />
      <DesktopTabs />

      <main id="main-content" className="flex min-h-0 flex-1 flex-col">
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
      <EmergencySheet />
    </div>
  );
}
