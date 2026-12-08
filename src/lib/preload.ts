"use client";

/**
 * Throttled audio preload queue.
 * Bounds concurrent TTS warm-up requests to protect low-memory devices
 * (and dev servers) from request floods. Max 2 concurrent + 250ms spacing.
 */

import { preloadWord } from "./speech";
import type { Lang } from "./types";

const queue: { text: string; lang: Lang; speed: number }[] = [];
let active = 0;
const MAX_CONCURRENT = 2;
const GAP_MS = 250;

let lastStart = 0;

function pump() {
  if (active >= MAX_CONCURRENT || queue.length === 0) return;
  const now = Date.now();
  const wait = Math.max(0, lastStart + GAP_MS - now);
  setTimeout(() => {
    const job = queue.shift();
    if (!job) return;
    active++;
    lastStart = Date.now();
    // reach into speech.ts preload (fire-and-forget) — we track completion
    // via a tiny settle delay since preload is internally cached.
    preloadWord(job.text, job.lang, { lang: job.lang, speed: job.speed });
    setTimeout(() => {
      active--;
      pump();
    }, 600);
  }, wait);
}

export function queuePreload(items: { text: string; lang: Lang; speed?: number }[], max = 10) {
  for (const it of items.slice(0, max)) {
    queue.push({ text: it.text, lang: it.lang, speed: it.speed ?? 1 });
  }
  pump();
}

export function clearPreloadQueue() {
  queue.length = 0;
}
