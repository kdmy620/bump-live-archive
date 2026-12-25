import { supabase } from './supabase';
import type {
  ArchiveDataset,
  LiveEvent,
  Release,
  SetlistEntry,
  Song,
} from '../types/archive';

export async function fetchMasterFromSupabase(): Promise<{
  releases: Release[];
  songs: Song[];
} | null> {
  const [releasesRes, songsRes] = await Promise.all([
    supabase
      .from('releases')
      .select('*')
      .order('release_date', { ascending: true }),
    supabase
      .from('songs')
      .select('*')
      .order('release_date', { ascending: true }),
  ]);

  if (releasesRes.error || songsRes.error) {
    console.warn('Supabase取得エラー:', releasesRes.error || songsRes.error);
    return null;
  }

  return {
    releases: (releasesRes.data ?? []) as Release[],
    songs: (songsRes.data ?? []) as Song[],
  };
}

export async function fetchArchiveFromSupabase(): Promise<{
  releases: Release[];
  songs: Song[];
  lives: LiveEvent[];
  setlistEntries: SetlistEntry[];
} | null> {
  const [releasesRes, songsRes, livesRes, setlistRes] = await Promise.all([
    supabase
      .from('releases')
      .select('*')
      .order('release_date', { ascending: true }),
    supabase
      .from('songs')
      .select('*')
      .order('release_date', { ascending: true }),
    supabase
      .from('lives')
      .select('*')
      .order('event_date', { ascending: false }),
    supabase
      .from('setlist_entries')
      .select('*')
      .order('order_no', { ascending: true }),
  ]);

  if (
    releasesRes.error ||
    songsRes.error ||
    livesRes.error ||
    setlistRes.error
  ) {
    console.warn(
      'Supabase取得エラー:',
      releasesRes.error ||
        songsRes.error ||
        livesRes.error ||
        setlistRes.error
    );
    return null;
  }

  return {
    releases: (releasesRes.data ?? []) as Release[],
    songs: (songsRes.data ?? []) as Song[],
    lives: (livesRes.data ?? []) as LiveEvent[],
    setlistEntries: (setlistRes.data ?? []) as SetlistEntry[],
  };
}

export async function createLiveInSupabase(
  live: Omit<LiveEvent, 'id'>
): Promise<LiveEvent | null> {
  const newLive: LiveEvent = {
    ...live,
    id: `live-${Date.now()}`,
  };

  const { data, error } = await supabase
    .from('lives')
    .insert([newLive])
    .select()
    .single();

  if (error) {
    console.error('ライブ登録エラー:', error);
    return null;
  }

  return data as LiveEvent;
}

export async function createSetlistEntryInSupabase(
  entry: Omit<SetlistEntry, 'id'>
): Promise<SetlistEntry | null> {
  const newEntry: SetlistEntry = {
    ...entry,
    id: `set-${Date.now()}`,
  };

  const { data, error } = await supabase
    .from('setlist_entries')
    .insert([newEntry])
    .select()
    .single();

  if (error) {
    console.error('セトリ登録エラー:', error);
    return null;
  }

  return data as SetlistEntry;
}

export async function updateLiveInSupabase(
  id: string,
  patch: Partial<Omit<LiveEvent, 'id'>>
): Promise<boolean> {
  const { error } = await supabase.from('lives').update(patch).eq('id', id);
  if (error) {
    console.error('ライブ更新エラー:', error);
    return false;
  }
  return true;
}

export async function deleteLiveInSupabase(id: string): Promise<boolean> {
  const { error: entriesError } = await supabase
    .from('setlist_entries')
    .delete()
    .eq('live_id', id);
  if (entriesError) {
    console.error('紐づくセトリ削除エラー:', entriesError);
    return false;
  }

  const { error } = await supabase.from('lives').delete().eq('id', id);
  if (error) {
    console.error('ライブ削除エラー:', error);
    return false;
  }
  return true;
}

export async function deleteSetlistEntryInSupabase(id: string): Promise<boolean> {
  const { error } = await supabase.from('setlist_entries').delete().eq('id', id);
  if (error) {
    console.error('セトリ削除エラー:', error);
    return false;
  }
  return true;
}

export async function reorderSetlistEntriesInSupabase(
  entries: SetlistEntry[]
): Promise<boolean> {
  for (const entry of entries) {
    const { error } = await supabase
      .from('setlist_entries')
      .update({ order_no: entry.order_no })
      .eq('id', entry.id);
    if (error) {
      console.error('セトリ並び替えエラー:', error);
      return false;
    }
  }
  return true;
}

export async function restoreArchiveToSupabase(
  dataset: ArchiveDataset
): Promise<boolean> {
  const { error: delEntriesErr } = await supabase
    .from('setlist_entries')
    .delete()
    .neq('id', '');
  if (delEntriesErr) {
    console.error('復元前セトリ削除エラー:', delEntriesErr);
    return false;
  }

  const { error: delLivesErr } = await supabase
    .from('lives')
    .delete()
    .neq('id', '');
  if (delLivesErr) {
    console.error('復元前ライブ削除エラー:', delLivesErr);
    return false;
  }

  if (dataset.lives.length > 0) {
    const { error: insLivesErr } = await supabase
      .from('lives')
      .upsert(dataset.lives);
    if (insLivesErr) {
      console.error('ライブ復元エラー:', insLivesErr);
      return false;
    }
  }

  if (dataset.setlistEntries.length > 0) {
    const { error: insEntriesErr } = await supabase
      .from('setlist_entries')
      .upsert(dataset.setlistEntries);
    if (insEntriesErr) {
      console.error('セトリ復元エラー:', insEntriesErr);
      return false;
    }
  }

  return true;
}