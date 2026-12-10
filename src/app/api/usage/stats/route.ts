import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/usage/stats?days=14
 * Communication analytics for the parent/specialist dashboard:
 *  - totals (all-time, this week, today)
 *  - first event date ("first independent communication")
 *  - top words (by usage count)
 *  - daily series (for the chart)
 *  - category distribution
 */
export async function GET(req: NextRequest) {
  const days = Math.min(90, Math.max(7, Number(req.nextUrl.searchParams.get("days") || 14)));

  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [total, totalWeek, totalToday, wordsTotal, firstEvent, topWords, daily, byType] = await Promise.all([
    db.usageEvent.count(),
    db.usageEvent.count({ where: { createdAt: { gte: weekAgo } } }),
    db.usageEvent.count({ where: { createdAt: { gte: todayStart } } }),
    // "Алғашқы 100 сөз" counts WORD taps only — phrases/keyboard/tests must not inflate it
    db.usageEvent.count({ where: { type: "word" } }),
    db.usageEvent.findFirst({ orderBy: { createdAt: "asc" } }),
    db.usageEvent.groupBy({
      by: ["symbolId"],
      _count: { symbolId: true },
      orderBy: { _count: { symbolId: "desc" } },
      take: 10,
      where: { symbolId: { not: null } },
    }),
    db.usageEvent.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true, type: true },
    }),
    db.usageEvent.groupBy({
      by: ["type"],
      _count: { type: true },
    }),
  ]);

  // resolve top word symbols
  const symbolIds = topWords.map((w) => w.symbolId).filter(Boolean) as string[];
  const symbols = symbolIds.length
    ? await db.symbol.findMany({ where: { id: { in: symbolIds } } })
    : [];
  const symbolById = new Map(symbols.map((s) => [s.id, s]));

  // build daily series (date -> count)
  const series: { date: string; count: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const count = daily.filter((e) => e.createdAt >= dayStart && e.createdAt < dayEnd).length;
    series.push({ date: dayStart.toISOString().slice(0, 10), count });
  }

  // active days (days with at least one event, all-time)
  const allDates = await db.usageEvent.findMany({ select: { createdAt: true } });
  const activeDays = new Set(allDates.map((e) => e.createdAt.toISOString().slice(0, 10))).size;

  return NextResponse.json({
    ok: true,
    stats: {
      total,
      wordsTotal,
      totalWeek,
      totalToday,
      activeDays,
      firstEventAt: firstEvent?.createdAt ?? null,
      topWords: topWords.map((w) => {
        const s = symbolById.get(w.symbolId!);
        return {
          symbolId: w.symbolId,
          count: w._count.symbolId,
          labelKk: s?.labelKk ?? "",
          labelRu: s?.labelRu ?? "",
          labelUz: s?.labelUz ?? "",
          image: s?.image ?? "",
        };
      }),
      series,
      byType: byType.map((t) => ({ type: t.type, count: t._count.type })),
    },
  });
}
