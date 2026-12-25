import { useMemo, useState } from 'react';
import type { calculateArchiveSummary } from '../../utils/stats';

type Summary = ReturnType<typeof calculateArchiveSummary>;
type SongStatRow = Summary['songStats'][number];

interface SongsViewProps {
  songStats: SongStatRow[];
}

export function SongsView({ songStats }: SongsViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songStats
      .map((raw) => {
        const item = raw as unknown as Record<string, unknown>;
        const songObj = (item.song ?? {}) as { id?: string; title?: string };
        const count =
          typeof item.count === 'number'
            ? item.count
            : typeof item.play_count === 'number'
              ? item.play_count
              : 0;
        const releases = Array.isArray(item.release_titles)
          ? (item.release_titles as string[]).join(' / ')
          : '';
        return {
          id: songObj.id ?? String(item.songId ?? item.song_id ?? ''),
          title: songObj.title ?? String(item.title ?? ''),
          releases,
          count,
        };
      })
      .filter((row) => !q || row.title.toLowerCase().includes(q) || row.releases.toLowerCase().includes(q))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, 'ja'));
  }, [songStats, query]);

  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="曲名で検索"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {filtered.map((row) => (
          <div
            key={row.id || row.title}
            className="flex items-center justify-between px-4 py-3 text-sm"
          >
            <div>
              <div className="font-semibold text-slate-900">{row.title}</div>
              {row.releases && (
                <div className="text-xs text-slate-500">{row.releases}</div>
              )}
            </div>
            <span className="text-xs font-bold text-slate-700">
              {row.count}回
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}