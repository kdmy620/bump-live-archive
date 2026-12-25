import { useMemo, useState } from 'react';
import type { LiveEvent, SetlistEntry, Song } from '../../types/archive';
import { SongAutocomplete } from '../SongAutocomplete';

interface LiveViewProps {
  lives: LiveEvent[];
  songs: Song[];
  setlistEntries: SetlistEntry[];
  onAddLive: (live: Omit<LiveEvent, 'id'>) => Promise<void>;
  onDeleteLive: (liveId: string) => Promise<void>;
  onAddSetlistEntry: (entry: Omit<SetlistEntry, 'id'>) => Promise<void>;
  onDeleteSetlistEntry: (entryId: string) => Promise<void>;
  onReorderSetlist: (
    liveId: string,
    entryId: string,
    direction: 'up' | 'down'
  ) => Promise<void>;
}

function normalizeSongTitle(text: string): string {
  return text.normalize('NFKC').trim().toLowerCase();
}

export function LiveView({
  lives,
  songs,
  setlistEntries,
  onAddLive,
  onDeleteLive,
  onAddSetlistEntry,
  onDeleteSetlistEntry,
  onReorderSetlist,
}: LiveViewProps) {
  const [eventDate, setEventDate] = useState('');
  const [tourName, setTourName] = useState('');
  const [venueName, setVenueName] = useState('');
  const [dayLabel, setDayLabel] = useState('');
  const [memo, setMemo] = useState('');
  const [submittingLive, setSubmittingLive] = useState(false);

  const [selectedLiveId, setSelectedLiveId] = useState<string>('');
  const [songQuery, setSongQuery] = useState<string>('');
  const [selectedSongId, setSelectedSongId] = useState<string>('');
  const [section, setSection] = useState<SetlistEntry['section']>('main');
  const [note, setNote] = useState('');
  const [submittingSong, setSubmittingSong] = useState(false);

  const activeLiveId = selectedLiveId || lives[0]?.id || '';

  const songMap = useMemo(() => {
    const map = new Map<string, Song>();
    for (const s of songs) map.set(s.id, s);
    return map;
  }, [songs]);

  const resolvedSongId = useMemo(() => {
    if (selectedSongId && songMap.has(selectedSongId)) {
      return selectedSongId;
    }
    const q = normalizeSongTitle(songQuery);
    if (!q) return '';
    const matched = songs.find((s) => normalizeSongTitle(s.title) === q);
    return matched?.id ?? '';
  }, [selectedSongId, songMap, songQuery, songs]);

  const handleLiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventDate || !tourName.trim() || !venueName.trim()) return;
    setSubmittingLive(true);
    try {
      await onAddLive({
        event_date: eventDate,
        tour_name: tourName.trim(),
        venue_name: venueName.trim(),
        day_label: dayLabel.trim() || undefined,
        memo: memo.trim(),
      });
      setEventDate('');
      setTourName('');
      setVenueName('');
      setDayLabel('');
      setMemo('');
    } finally {
      setSubmittingLive(false);
    }
  };

  const handleSongSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLiveId || !resolvedSongId) return;
    const currentEntries = setlistEntries.filter((x) => x.live_id === activeLiveId);
    const nextOrder =
      currentEntries.reduce((max, x) => Math.max(max, x.order_no), 0) + 1;

    setSubmittingSong(true);
    try {
      await onAddSetlistEntry({
        live_id: activeLiveId,
        song_id: resolvedSongId,
        order_no: nextOrder,
        section,
        note: note.trim() || undefined,
      });
      setSongQuery('');
      setSelectedSongId('');
      setNote('');
    } finally {
      setSubmittingSong(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ライブ登録フォーム（スマホ縦積み・タップしやすさ重視） */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">ライブを登録</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          参戦日・ツアー・会場とメモを記録します。
        </p>

        <form onSubmit={handleLiveSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              公演日 *
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-slate-700 focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              公演回・DAY
              <input
                type="text"
                placeholder="例: DAY2 / ファイナル"
                value={dayLabel}
                onChange={(e) => setDayLabel(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-slate-700 focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            ツアー名 *
            <input
              type="text"
              required
              placeholder="例: Sphery Rendezvous"
              value={tourName}
              onChange={(e) => setTourName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-slate-700 focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            会場名 *
            <input
              type="text"
              required
              placeholder="例: 東京ドーム"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-slate-700 focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            メモ（座席・MC・感想など）
            <textarea
              rows={3}
              placeholder="例: アリーナBブロック、アンコール前のMCが心に残った"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-slate-700 focus:bg-white focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={submittingLive}
            className="w-full rounded-xl bg-slate-900 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {submittingLive ? '保存中...' : 'ライブを登録'}
          </button>
        </form>
      </section>

      {/* セトリ追加フォーム */}
      {lives.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">セトリに曲を追加</h2>
          <form onSubmit={handleSongSubmit} className="mt-3.5 space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              対象ライブ
              <select
                value={activeLiveId}
                onChange={(e) => setSelectedLiveId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900"
              >
                {lives.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.event_date} {l.tour_name}（{l.venue_name}）
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="block text-xs font-semibold text-slate-700">
                <span className="block">楽曲</span>
                <div className="mt-1.5">
                  <SongAutocomplete
                    songs={songs}
                    value={songQuery}
                    selectedSongId={resolvedSongId}
                    onChangeText={(text) => {
                      setSongQuery(text);
                      setSelectedSongId('');
                    }}
                    onSelectSong={(song) => {
                      setSongQuery(song.title);
                      setSelectedSongId(song.id);
                    }}
                  />
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                区分
                <select
                  value={section}
                  onChange={(e) =>
                    setSection(e.target.value as SetlistEntry['section'])
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900"
                >
                  <option value="main">本編</option>
                  <option value="encore">アンコール</option>
                  <option value="encore2">Wアンコール</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={submittingSong || !resolvedSongId}
              className="w-full rounded-xl bg-slate-700 py-3 text-sm font-semibold text-white transition hover:bg-slate-600 disabled:opacity-50"
            >
              {submittingSong ? '追加中...' : 'セトリに追加'}
            </button>
          </form>
        </section>
      )}

      {/* 登録済みライブ一覧（削除＋セトリ並び替え・削除） */}
      <section className="space-y-3">
        <h2 className="px-1 text-sm font-bold text-slate-800">
          登録済みライブ（{lives.length}件）
        </h2>

        {lives.map((live) => {
          const entries = setlistEntries
            .filter((e) => e.live_id === live.id)
            .slice()
            .sort((a, b) => a.order_no - b.order_no);

          return (
            <article
              key={live.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-600">
                    {live.event_date}
                    {live.day_label ? ` / ${live.day_label}` : ''}
                  </p>
                  <h3 className="text-base font-bold text-slate-900">
                    {live.tour_name}
                  </h3>
                  <p className="text-xs text-slate-600">{live.venue_name}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `「${live.event_date} ${live.tour_name}」と紐づくセトリを削除しますか？`
                      )
                    ) {
                      void onDeleteLive(live.id);
                    }
                  }}
                  className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  削除
                </button>
              </div>

              {live.memo && (
                <p className="whitespace-pre-wrap rounded-xl bg-slate-100 px-3 py-2 text-xs leading-relaxed text-slate-700">
                  {live.memo}
                </p>
              )}

              <div className="border-t border-slate-100 pt-2.5">
                <p className="mb-2 text-[11px] font-semibold text-slate-500">
                  セトリ（{entries.length}曲）— ↑↓で順番変更
                </p>

                {entries.length === 0 ? (
                  <p className="text-xs text-slate-400">未登録</p>
                ) : (
                  <ul className="space-y-1.5">
                    {entries.map((entry, idx) => {
                      const title =
                        songMap.get(entry.song_id)?.title ?? entry.song_id;
                      return (
                        <li
                          key={entry.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 text-xs"
                        >
                          <span className="truncate text-slate-800">
                            <strong className="mr-1.5 text-slate-500">
                              {idx + 1}.
                            </strong>
                            {title}
                          </span>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                void onReorderSetlist(live.id, entry.id, 'up')
                              }
                              aria-label="上へ移動"
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-30"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx === entries.length - 1}
                              onClick={() =>
                                void onReorderSetlist(live.id, entry.id, 'down')
                              }
                              aria-label="下へ移動"
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-30"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onDeleteSetlistEntry(entry.id)
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-600 hover:border-red-300 hover:text-red-700"
                            >
                              削除
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}