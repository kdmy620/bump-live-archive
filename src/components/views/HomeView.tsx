import type { LiveEvent } from '../../types/archive';
import type { calculateArchiveSummary } from '../../utils/stats';

type Summary = ReturnType<typeof calculateArchiveSummary>;

interface HomeViewProps {
  summary: Summary;
  recentLives: LiveEvent[];
  onNavigateLive: () => void;
}

function pickNumber(obj: Record<string, unknown>, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
  }
  return fallback;
}

export function HomeView({
  summary,
  recentLives,
  onNavigateLive,
}: HomeViewProps) {
  const latestLives = recentLives.slice(0, 3);
  const rawSummary = summary as unknown as Record<string, unknown>;

  const totalSetlistEntries = pickNumber(rawSummary, [
    'totalSetlistEntries',
    'total_setlist_entries',
    'totalEntries',
    'setlistCount',
  ]);

  const songStatsArray = Array.isArray(rawSummary.songStats)
    ? rawSummary.songStats
    : [];

  const uniqueSongsCount = pickNumber(
    rawSummary,
    ['uniqueSongsCount', 'unique_songs_count', 'totalSongs', 'songCount'],
    songStatsArray.length
  );

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">ホーム</h2>
            <p className="text-xs text-slate-500">
              ライブ {summary.totalLives}件 / セトリ {totalSetlistEntries}曲 / 曲種 {uniqueSongsCount}曲
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateLive}
            className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white"
          >
            Liveへ
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
        <h3 className="text-sm font-bold text-slate-900">最近の参戦</h3>
        {latestLives.length === 0 ? (
          <p className="text-xs text-slate-500">データがありません。</p>
        ) : (
          <ul className="space-y-2">
            {latestLives.map((live) => (
              <li
                key={live.id}
                className="rounded-lg border border-slate-100 bg-slate-50 p-3"
              >
                <div className="text-xs text-slate-500">
                  {live.event_date} / {live.venue_name}
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {live.tour_name}
                </div>
                {live.memo && (
                  <p className="mt-1 text-xs text-slate-600">{live.memo}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}