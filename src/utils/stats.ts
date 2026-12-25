import type {
  ArchiveDataset,
  SongAggregatedStats,
  Song,
} from '../types/archive';

export interface ArchiveSummary {
  totalLives: number;
  totalPlays: number;
  heardStandardSongsCount: number;
  totalStandardSongsCount: number;
  standardCompletionRate: number; // 0〜100
  unheardStandardSongsCount: number;
  specialSongsHeardCount: number;
  yearlyLives: { year: string; count: number }[];
  yearlyPlays: { year: string; count: number }[];
  tourLives: { tour: string; count: number }[];
  songStats: SongAggregatedStats[];
  ranking: SongAggregatedStats[];
  onceHeardSongs: SongAggregatedStats[];
  unheardSongs: Song[];
}

export function calculateArchiveSummary(data: ArchiveDataset): ArchiveSummary {
  const liveMap = new Map(data.lives.map((l) => [l.id, l]));
  const releaseMap = new Map(data.releases.map((r) => [r.id, r]));

  // 曲ごとの収録作品名リストを作成
  const songReleasesMap = new Map<string, string[]>();
  for (const sr of data.songReleases) {
    const rel = releaseMap.get(sr.release_id);
    if (!rel) continue;
    const current = songReleasesMap.get(sr.song_id) ?? [];
    if (!current.includes(rel.title)) {
      current.push(rel.title);
    }
    songReleasesMap.set(sr.song_id, current);
  }

  // 曲ごとの演奏集計用マップ
  const playCountMap = new Map<string, number>();
  const liveIdsMap = new Map<string, Set<string>>();
  const datesMap = new Map<string, string[]>();

  // 年別演奏数
  const yearlyPlaysMap = new Map<string, number>();

  for (const entry of data.setlistEntries) {
    const live = liveMap.get(entry.live_id);
    if (!live) continue;

    playCountMap.set(entry.song_id, (playCountMap.get(entry.song_id) ?? 0) + 1);

    const liveSet = liveIdsMap.get(entry.song_id) ?? new Set<string>();
    liveSet.add(live.id);
    liveIdsMap.set(entry.song_id, liveSet);

    const dateList = datesMap.get(entry.song_id) ?? [];
    dateList.push(live.event_date);
    datesMap.set(entry.song_id, dateList);

    const year = live.event_date.slice(0, 4);
    if (year) {
      yearlyPlaysMap.set(year, (yearlyPlaysMap.get(year) ?? 0) + 1);
    }
  }

  const songStats: SongAggregatedStats[] = data.songs.map((song) => {
    const dates = (datesMap.get(song.id) ?? []).slice().sort();
    return {
      song,
      play_count: playCountMap.get(song.id) ?? 0,
      live_count: liveIdsMap.get(song.id)?.size ?? 0,
      first_heard_date: dates[0] ?? null,
      last_heard_date: dates[dates.length - 1] ?? null,
      release_titles: songReleasesMap.get(song.id) ?? [],
    };
  });

  const standardStats = songStats.filter((s) => !s.song.is_special);
  const specialStats = songStats.filter((s) => s.song.is_special);

  const heardStandardSongsCount = standardStats.filter(
    (s) => s.play_count > 0
  ).length;
  const totalStandardSongsCount = standardStats.length;
  const standardCompletionRate =
    totalStandardSongsCount > 0
      ? Math.round((heardStandardSongsCount / totalStandardSongsCount) * 1000) /
        10
      : 0;

  const unheardStandardSongsCount = standardStats.filter(
    (s) => s.play_count === 0
  ).length;

  const specialSongsHeardCount = specialStats.filter(
    (s) => s.play_count > 0
  ).length;

  // 年別参戦数
  const yearlyLivesMap = new Map<string, number>();
  const tourLivesMap = new Map<string, number>();
  for (const live of data.lives) {
    const year = live.event_date.slice(0, 4);
    if (year) {
      yearlyLivesMap.set(year, (yearlyLivesMap.get(year) ?? 0) + 1);
    }
    tourLivesMap.set(live.tour_name, (tourLivesMap.get(live.tour_name) ?? 0) + 1);
  }

  const yearlyLives = Array.from(yearlyLivesMap.entries())
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year.localeCompare(b.year));

  const yearlyPlays = Array.from(yearlyPlaysMap.entries())
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year.localeCompare(b.year));

  const tourLives = Array.from(tourLivesMap.entries())
    .map(([tour, count]) => ({ tour, count }))
    .sort((a, b) => b.count - a.count);

  const ranking = songStats
    .filter((s) => s.play_count > 0)
    .slice()
    .sort((a, b) => b.play_count - a.play_count || b.live_count - a.live_count);

  const onceHeardSongs = songStats.filter((s) => s.play_count === 1);
  const unheardSongs = standardStats
    .filter((s) => s.play_count === 0)
    .map((s) => s.song);

  return {
    totalLives: data.lives.length,
    totalPlays: data.setlistEntries.length,
    heardStandardSongsCount,
    totalStandardSongsCount,
    standardCompletionRate,
    unheardStandardSongsCount,
    specialSongsHeardCount,
    yearlyLives,
    yearlyPlays,
    tourLives,
    songStats,
    ranking,
    onceHeardSongs,
    unheardSongs,
  };
}