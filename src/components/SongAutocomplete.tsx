import { useMemo, useState } from 'react';
import type { Song } from '../types/archive';

interface SongAutocompleteProps {
  songs: Song[];
  value: string;
  selectedSongId: string;
  onChangeText: (text: string) => void;
  onSelectSong: (song: Song) => void;
}

function normalizeQuery(text: string): string {
  return text.normalize('NFKC').trim().toLowerCase();
}

export function SongAutocomplete({
  songs,
  value,
  selectedSongId,
  onChangeText,
  onSelectSong,
}: SongAutocompleteProps) {
  const [open, setOpen] = useState(false);

  const candidates = useMemo(() => {
    const q = normalizeQuery(value);
    if (!q) return songs.slice(0, 8);

    const startsWith: Song[] = [];
    const includes: Song[] = [];

    for (const song of songs) {
      const norm = normalizeQuery(song.title);
      if (norm.startsWith(q)) {
        startsWith.push(song);
      } else if (norm.includes(q)) {
        includes.push(song);
      }
    }

    return [...startsWith, ...includes].slice(0, 10);
  }, [songs, value]);

  const exactMatch = useMemo(() => {
    const q = normalizeQuery(value);
    if (!q) return undefined;
    return songs.find((s) => normalizeQuery(s.title) === q);
  }, [songs, value]);

  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 150);
        }}
        onChange={(e) => {
          onChangeText(e.target.value);
          setOpen(true);
        }}
        placeholder="曲名を入力（例: 天体観測、ray、カルマ）"
        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2b5876] focus:bg-white focus:outline-none"
      />

      {value.trim() !== '' && (
        <p className="mt-1 text-[11px] text-slate-500">
          {selectedSongId || exactMatch
            ? 'マスタの楽曲と紐づいています'
            : 'マスタ未登録の曲名として扱われます'}
        </p>
      )}

      {open && candidates.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
          {candidates.map((song) => (
            <li key={song.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelectSong(song);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm hover:bg-[#eef4f8]"
              >
                <span className="font-semibold text-slate-900">{song.title}</span>
                <span className="ml-2 shrink-0 text-[11px] text-[#2b5876]">
                  選択
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}