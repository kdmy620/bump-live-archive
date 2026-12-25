export type TabKey = 'home' | 'live' | 'songs' | 'stats' | 'more';

export type ReleaseType =
  | 'album'
  | 'single'
  | 'ep'
  | 'digital'
  | 'compilation'
  | 'other';

export interface Song {
  id: string;
  title: string;
  first_release_id: string | null;
  release_date: string | null; // YYYY-MM-DD
  is_special: boolean; // カバー曲・コラボ曲など通常制覇率と分けるフラグ
  notes?: string;
}

export interface Release {
  id: string;
  title: string;
  release_type: ReleaseType;
  release_date: string | null; // YYYY-MM-DD
}

export interface SongRelease {
  id: string;
  song_id: string;
  release_id: string;
  track_no?: number;
  is_bonus_track?: boolean;
}

export interface LiveEvent {
  id: string;
  event_date: string; // YYYY-MM-DD
  tour_name: string;
  venue_name: string;
  day_label?: string; // 例: DAY1, 追加公演 など
  seat_info?: string;
  memo?: string;
  photo_urls?: string[];
}

export interface SetlistEntry {
  id: string;
  live_id: string;
  song_id: string;
  order_no: number;
  section?: 'main' | 'encore' | 'encore2';
  note?: string;
}

export interface SongAggregatedStats {
  song: Song;
  play_count: number; // 累計演奏回数（同公演内複数回もカウント）
  live_count: number; // 聴いた公演数（ユニークな公演数）
  first_heard_date: string | null;
  last_heard_date: string | null;
  release_titles: string[];
}

export interface ArchiveDataset {
  songs: Song[];
  releases: Release[];
  songReleases: SongRelease[];
  lives: LiveEvent[];
  setlistEntries: SetlistEntry[];
}