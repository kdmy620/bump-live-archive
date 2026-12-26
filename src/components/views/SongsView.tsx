import { useMemo, useState } from 'react';
import type { SetlistEntry, Song, SongAggregatedStats } from '../../types/archive';

interface SongsViewProps {
  songStats: SongAggregatedStats[];
  songs?: Song[];
  setlistEntries?: SetlistEntry[];
  onAddSong?: (song: Omit<Song, 'id'>) => Promise<void> | void;
  onDeleteSong?: (songId: string) => Promise<void> | void;
  onMergeDuplicateSongs?: (
    keepSongId: string,
    duplicateSongIds: string[]
  ) => Promise<void> | void;
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

export function SongsView({
  songStats,
  songs,
  setlistEntries = [],
  onAddSong,
  onDeleteSong,
  onMergeDuplicateSongs,
}: SongsViewProps) {
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [isSpecial, setIsSpecial] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [mergeTargetBySongId, setMergeTargetBySongId] = useState<Record<string, string>>({});

  const allSongs = useMemo(() => {
    if (songs && songs.length > 0) return songs;
    return songStats.map((s) => s.song);
  }, [songs, songStats]);

  const statsMap = useMemo(() => {
    return new Map(songStats.map((s) => [s.song.id, s]));
  }, [songStats]);

  const usageCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of setlistEntries) {
      map.set(e.song_id, (map.get(e.song_id) ?? 0) + 1);
    }
    return map;
  }, [setlistEntries]);

  const duplicateGroups = useMemo(() => {
    const groups = new Map<string, Song[]>();
    for (const s of allSongs) {
      const key = normalizeTitle(s.title);
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(s);
      groups.set(key, list);
    }

    return Array.from(groups.entries())
      .filter(([, list]) => list.length > 1)
      .map(([key, list]) => {
        const sorted = list.slice().sort((a, b) => {
          const playA = statsMap.get(a.id)?.play_count ?? usageCountMap.get(a.id) ?? 0;
          const playB = statsMap.get(b.id)?.play_count ?? usageCountMap.get(b.id) ?? 0;
          if (playB !== playA) return playB - playA;
          return a.id.localeCompare(b.id);
        });
        return {
          key,
          keep: sorted[0],
          duplicates: sorted.slice(1),
          all: sorted,
        };
      });
  }, [allSongs, statsMap, usageCountMap]);

  const filteredSongs = useMemo(() => {
    const q = normalizeTitle(query);
    return allSongs
      .filter((s) => !q || normalizeTitle(s.title).includes(q))
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title, 'ja'));
  }, [allSongs, query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddSong) return;
    const trimmed = title.trim();
    if (!trimmed) return;

    const dup = allSongs.find(
      (s) => normalizeTitle(s.title) === normalizeTitle(trimmed)
    );
    if (dup) {
      const ok = window.confirm(
        `同じ表記（大文字小文字無視）の曲「${dup.title}」がすでにあります。それでも追加しますか？`
      );
      if (!ok) return;
    }

    setBusy(true);
    setStatusMessage(null);
    try {
      await onAddSong({
        title: trimmed,
        first_release_id: null,
        release_date: releaseDate.trim() ? releaseDate.trim() : null,
        is_special: isSpecial,
        notes: notes.trim() || undefined,
      });
      setTitle('');
      setReleaseDate('');
      setIsSpecial(false);
      setNotes('');
      setStatusMessage(`「${trimmed}」を追加しました。`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (song: Song) => {
    if (!onDeleteSong) return;
    const count = usageCountMap.get(song.id) ?? 0;
    if (count > 0) {
      const targetId = mergeTargetBySongId[song.id];
      if (!targetId || !onMergeDuplicateSongs) {
        alert(
          `「${song.title}」はセトリ ${count} 件に紐づいています。先に統合先の曲を選んで「統合して削除」してください。`
        );
        return;
      }
      const targetSong = allSongs.find((s) => s.id === targetId);
      const ok = window.confirm(
        `「${song.title}」のセトリ ${count} 件を「${targetSong?.title ?? targetId}」へ付け替えてから削除しますか？`
      );
      if (!ok) return;

      setBusy(true);
      setStatusMessage(null);
      try {
        await onMergeDuplicateSongs(targetId, [song.id]);
        setStatusMessage(`「${song.title}」を統合して削除しました。`);
      } finally {
        setBusy(false);
      }
      return;
    }

    const ok = window.confirm(`「${song.title}」を削除しますか？`);
    if (!ok) return;

    setBusy(true);
    setStatusMessage(null);
    try {
      await onDeleteSong(song.id);
      setStatusMessage(`「${song.title}」を削除しました。`);
    } finally {
      setBusy(false);
    }
  };

  const handleMergeGroup = async (keepId: string, dupIds: string[], label: string) => {
    if (!onMergeDuplicateSongs) return;
    const ok = window.confirm(
      `「${label}」の重複 ${dupIds.length} 件を統合して削除しますか？（セトリの紐づけも引き継ぎます）`
    );
    if (!ok) return;

    setBusy(true);
    setStatusMessage(null);
    try {
      await onMergeDuplicateSongs(keepId, dupIds);
      setStatusMessage(`「${label}」の重複を統合しました。`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">曲を追加</h2>
          <span className="text-xs text-slate-500">全 {allSongs.length} 曲</span>
        </div>
        <form onSubmit={handleCreate} className="grid gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="曲名（必須）"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={releaseDate}
            onChange={(e) => setReleaseDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="メモ（任意）"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isSpecial}
                onChange={(e) => setIsSpecial(e.target.checked)}
              />
              カバー・コラボ等
            </label>
            <button
              type="submit"
              disabled={busy || !onAddSong}
              className="rounded-lg bg-[#2b5876] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              追加
            </button>
          </div>
        </form>
        {statusMessage && (
          <p className="text-xs font-medium text-emerald-700">{statusMessage}</p>
        )}
      </div>

      {duplicateGroups.length > 0 && onMergeDuplicateSongs && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-amber-950">
            大文字小文字の重複候補（{duplicateGroups.length} グループ）
          </h3>
          <div className="space-y-2">
            {duplicateGroups.map((g) => (
              <div
                key={g.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">残す: {g.keep.title}</span>
                  <span className="ml-2 text-slate-500">
                    削除対象: {g.duplicates.map((d) => d.title).join(', ')}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleMergeGroup(
                      g.keep.id,
                      g.duplicates.map((d) => d.id),
                      g.keep.title
                    )
                  }
                  className="rounded-md bg-amber-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                >
                  統合して削除
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="曲名で検索..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <ul className="divide-y divide-slate-100">
          {filteredSongs.map((song) => {
            const st = statsMap.get(song.id);
            const usage = usageCountMap.get(song.id) ?? 0;
            return (
              <li
                key={song.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{song.title}</p>
                  <p className="text-xs text-slate-500">
                    演奏 {st?.play_count ?? 0} 回 / セトリ紐づけ {usage} 件
                    {song.release_date ? ` / ${song.release_date}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {usage > 0 && onMergeDuplicateSongs && (
                    <select
                      value={mergeTargetBySongId[song.id] ?? ''}
                      onChange={(e) =>
                        setMergeTargetBySongId((prev) => ({
                          ...prev,
                          [song.id]: e.target.value,
                        }))
                      }
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      <option value="">統合先を選択</option>
                      {allSongs
                        .filter((other) => other.id !== song.id)
                        .map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.title}
                          </option>
                        ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={busy || !onDeleteSong}
                    onClick={() => void handleDelete(song)}
                    className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    {usage > 0 ? '統合して削除' : '削除'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}