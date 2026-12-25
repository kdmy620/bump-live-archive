import { useMemo, useState } from 'react';
import type { LiveEvent, SetlistEntry, Song } from '../../types/archive';
import type { calculateArchiveSummary } from '../../utils/stats';

type Summary = ReturnType<typeof calculateArchiveSummary>;

interface StatsViewProps {
  summary: Summary;
  songs?: Song[];
  lives?: LiveEvent[];
  setlistEntries?: SetlistEntry[];
}

interface NormalizedSongStat {
  id: string;
  title: string;
  isSpecial: boolean;
  playCount: number;
  liveCount: number;
  lastHeardDate: string | null;
}

function pickNumber(obj: Record<string, unknown>, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
  }
  return fallback;
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) return val;
  }
  return null;
}

function normalizeQuery(text: string): string {
  return text.normalize('NFKC').trim().toLowerCase();
}

export function StatsView({
  summary,
  songs = [],
  lives = [],
  setlistEntries = [],
}: StatsViewProps) {
  const [unheardQuery, setUnheardQuery] = useState('');
  const [includeSpecialInRate, setIncludeSpecialInRate] = useState(true);
  const [rankingLimit, setRankingLimit] = useState<10 | 30 | 'all'>(10);

  const rawSummary = summary as unknown as Record<string, unknown>;

  const liveDateById = useMemo(() => {
    const map = new Map<string, string>();
    for (const live of lives) {
      if (live.id && live.event_date) {
        map.set(live.id, live.event_date);
      }
    }
    return map;
  }, [lives]);

  const entryStatsBySongId = useMemo(() => {
    const map = new Map<
      string,
      { playCount: number; liveIds: Set<string>; lastDate: string | null }
    >();
    for (const entry of setlistEntries) {
      if (!entry.song_id) continue;
      const current = map.get(entry.song_id) ?? {
        playCount: 0,
        liveIds: new Set<string>(),
        lastDate: null,
      };
      current.playCount += 1;
      if (entry.live_id) {
        current.liveIds.add(entry.live_id);
        const eventDate = liveDateById.get(entry.live_id);
        if (
          eventDate &&
          (!current.lastDate || eventDate.localeCompare(current.lastDate) > 0)
        ) {
          current.lastDate = eventDate;
        }
      }
      map.set(entry.song_id, current);
    }
    return map;
  }, [setlistEntries, liveDateById]);

  const normalizedStats = useMemo<NormalizedSongStat[]>(() => {
    const fromSummary = Array.isArray(summary.songStats) ? summary.songStats : [];
    const map = new Map<string, NormalizedSongStat>();

    for (const raw of fromSummary) {
      const item = raw as unknown as Record<string, unknown>;
      const songObj = (item.song ?? {}) as Partial<Song>;
      const id = String(songObj.id ?? item.songId ?? item.song_id ?? '');
      const title = String(songObj.title ?? item.title ?? '');
      if (!id && !title) continue;

      const key = id || `title:${title}`;
      const playCount = pickNumber(item, ['play_count', 'count', 'totalCount'], 0);
      const liveCount = pickNumber(item, ['live_count', 'liveCount'], 0);
      const lastHeardDate = pickString(item, [
        'last_heard_date',
        'lastHeardDate',
        'last_played_at',
      ]);

      map.set(key, {
        id,
        title,
        isSpecial: Boolean(songObj.is_special ?? item.is_special ?? false),
        playCount,
        liveCount,
        lastHeardDate,
      });
    }

    for (const song of songs) {
      const key = song.id || `title:${song.title}`;
      const entryStat = entryStatsBySongId.get(song.id);
      const existing = map.get(key);

      if (existing) {
        const mergedPlay = Math.max(existing.playCount, entryStat?.playCount ?? 0);
        const mergedLive = Math.max(existing.liveCount, entryStat?.liveIds.size ?? 0);
        const mergedLast =
          existing.lastHeardDate && entryStat?.lastDate
            ? existing.lastHeardDate.localeCompare(entryStat.lastDate) >= 0
              ? existing.lastHeardDate
              : entryStat.lastDate
            : existing.lastHeardDate ?? entryStat?.lastDate ?? null;

        map.set(key, {
          ...existing,
          title: song.title || existing.title,
          isSpecial: song.is_special,
          playCount: mergedPlay,
          liveCount: mergedLive,
          lastHeardDate: mergedLast,
        });
      } else {
        map.set(key, {
          id: song.id,
          title: song.title,
          isSpecial: song.is_special,
          playCount: entryStat?.playCount ?? 0,
          liveCount: entryStat?.liveIds.size ?? 0,
          lastHeardDate: entryStat?.lastDate ?? null,
        });
      }
    }

    return Array.from(map.values());
  }, [summary.songStats, songs, entryStatsBySongId]);

  const metrics = useMemo(() => {
    const targetSongs = includeSpecialInRate
      ? normalizedStats
      : normalizedStats.filter((s) => !s.isSpecial);

    const totalSongs = targetSongs.length;
    const heardSongs = targetSongs.filter((s) => s.playCount > 0);
    const unheardSongs = targetSongs
      .filter((s) => s.playCount === 0)
      .sort((a, b) => a.title.localeCompare(b.title, 'ja'));

    const heardCount = heardSongs.length;
    const unheardCount = unheardSongs.length;
    const completionRate = totalSongs === 0 ? 0 : (heardCount / totalSongs) * 100;

    const totalPlaysFromEntries = setlistEntries.length;
    const totalPlaysFromSummary = pickNumber(rawSummary, [
      'totalSetlistEntries',
      'total_setlist_entries',
      'totalEntries',
      'setlistCount',
    ]);
    const totalPlays =
      totalPlaysFromEntries > 0 ? totalPlaysFromEntries : totalPlaysFromSummary;

    return {
      totalSongs,
      heardCount,
      unheardCount,
      completionRate,
      totalPlays,
      unheardSongs,
    };
  }, [normalizedStats, includeSpecialInRate, setlistEntries.length, rawSummary]);

  const filteredUnheardSongs = useMemo(() => {
    const q = normalizeQuery(unheardQuery);
    if (!q) return metrics.unheardSongs;
    return metrics.unheardSongs.filter((song) =>
      normalizeQuery(song.title).includes(q)
    );
  }, [metrics.unheardSongs, unheardQuery]);

  const ranking = useMemo(() => {
    const sorted = normalizedStats
      .filter((row) => row.playCount > 0)
      .sort(
        (a, b) =>
          b.playCount - a.playCount ||
          b.liveCount - a.liveCount ||
          a.title.localeCompare(b.title, 'ja')
      );
    if (rankingLimit === 'all') return sorted;
    return sorted.slice(0, rankingLimit);
  }, [normalizedStats, rankingLimit]);

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">既聴消化率</h2>
            <p className="text-xs text-slate-500">
              既聴 {metrics.heardCount} / 全 {metrics.totalSongs} 曲（未聴{' '}
              {metrics.unheardCount} 曲）
            </p>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSpecialInRate}
              onChange={(e) => setIncludeSpecialInRate(e.target.checked)}
              className="rounded border-slate-300"
            />
            特別曲も分母に含める
          </label>
        </div>

        <div className="flex items-baseline justify-between">
          <span className="text-2xl font-bold text-slate-900">
            {metrics.completionRate.toFixed(1)}%
          </span>
          <span className="text-xs text-slate-500">
            参戦 {summary.totalLives} 公演 / 延べ {metrics.totalPlays} 回
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#2b5876] transition-all"
            style={{ width: `${Math.min(100, Math.max(0, metrics.completionRate))}%` }}
          />
        </div>
      </section>

      <section className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-500">既聴曲数</div>
          <div className="text-xl font-bold text-slate-900">{metrics.heardCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-500">未聴曲数</div>
          <div className="text-xl font-bold text-slate-900">{metrics.unheardCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-500">延べ演奏回数</div>
          <div className="text-xl font-bold text-slate-900">{metrics.totalPlays}</div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">演奏回数ランキング</h2>
          <div className="flex items-center gap-1 text-xs">
            {([10, 30, 'all'] as const).map((limit) => (
              <button
                key={String(limit)}
                type="button"
                onClick={() => setRankingLimit(limit)}
                className={`rounded-md px-2 py-1 border ${
                  rankingLimit === limit
                    ? 'border-[#2b5876] bg-[#eef4f8] font-semibold text-[#2b5876]'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {limit === 'all' ? '全件' : `TOP ${limit}`}
              </button>
            ))}
          </div>
        </div>

        {ranking.length === 0 ? (
          <p className="text-xs text-slate-500">まだ演奏データがありません。</p>
        ) : (
          <ol className="divide-y divide-slate-100 text-sm">
            {ranking.map((row, idx) => (
              <li
                key={row.id || row.title}
                className="flex items-center justify-between py-2 gap-3"
              >
                <div className="min-w-0">
                  <span className="text-slate-900 font-medium">
                    {idx + 1}. {row.title}
                  </span>
                  {row.lastHeardDate && (
                    <span className="ml-2 text-[11px] text-slate-400">
                      最終: {row.lastHeardDate}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-bold text-slate-700">
                  {row.playCount}回
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            まだ一度も聴いていない曲（{filteredUnheardSongs.length}曲）
          </h2>
          <input
            type="search"
            value={unheardQuery}
            onChange={(e) => setUnheardQuery(e.target.value)}
            placeholder="曲名で部分一致検索..."
            className="w-full sm:w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2b5876] focus:outline-none"
          />
        </div>

        {filteredUnheardSongs.length === 0 ? (
          <p className="text-xs text-slate-500">
            {unheardQuery
              ? '一致する未聴曲はありません。'
              : '未聴曲はありません（全曲制覇達成！）。'}
          </p>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm max-h-80 overflow-y-auto pr-1">
            {filteredUnheardSongs.map((song) => (
              <li
                key={song.id || song.title}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-slate-800"
              >
                <span className="truncate">{song.title}</span>
                {song.isSpecial && (
                  <span className="ml-2 shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                    特別
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}