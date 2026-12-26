import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type {
  ArchiveDataset,
  LiveEvent,
  SetlistEntry,
  Song,
  TabKey,
} from './types/archive';
import { INITIAL_ARCHIVE_DATA } from './data/sampleData';
import { calculateArchiveSummary } from './utils/stats';
import { supabase } from './lib/supabase';
import {
  createLiveInSupabase,
  createSetlistEntryInSupabase,
  createSongInSupabase,
  deleteLiveInSupabase,
  deleteSetlistEntryInSupabase,
  deleteSongInSupabase,
  fetchArchiveFromSupabase,
  mergeDuplicateSongsInSupabase,
  reorderSetlistEntriesInSupabase,
  restoreArchiveToSupabase,
} from './lib/archiveApi';
import { BottomNav } from './components/BottomNav';
import { LoginView } from './components/LoginView';
import { HomeView } from './components/views/HomeView';
import { LiveView } from './components/views/LiveView';
import { SongsView } from './components/views/SongsView';
import { StatsView } from './components/views/StatsView';
import { MoreView } from './components/views/MoreView';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [dataset, setDataset] = useState<ArchiveDataset>(INITIAL_ARCHIVE_DATA);
  const [session, setSession] = useState<Session | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const loadArchive = useCallback(async (showLoading = false) => {
    if (showLoading) setIsSyncing(true);
    try {
      const archive = await fetchArchiveFromSupabase();
      if (!archive) {
        setBannerError(
          'Supabase から最新データを取得できませんでした。表示中のキャッシュ・初期データで継続しています。'
        );
        return;
      }

      setDataset((prev) => ({
        ...prev,
        releases: archive.releases.length > 0 ? archive.releases : prev.releases,
        songs: archive.songs.length > 0 ? archive.songs : prev.songs,
        lives: archive.lives,
        setlistEntries: archive.setlistEntries,
      }));
      setBannerError(null);
    } catch (err) {
      setBannerError(
        getErrorMessage(
          err,
          '通信エラーが発生しました。オフライン時は閲覧のみ可能です。'
        )
      );
    } finally {
      if (showLoading) setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadArchive(true).finally(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [loadArchive]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void loadArchive(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setBannerError('オフライン状態です。通信が戻るまで保存・削除はできません。');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadArchive]);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session ?? null);
      })
      .catch(() => {
        if (active) setSession(null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession) {
        setShowLoginModal(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const requireMutationReady = () => {
    if (!isOnline) {
      setBannerError('オフライン中のため保存・削除はできません。電波状況を確認してください。');
      alert('オフライン中のため保存・削除はできません。');
      return false;
    }
    if (!session) {
      setShowLoginModal(true);
      return false;
    }
    return true;
  };

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      alert('ログアウトに失敗しました。通信状況を確認してください。');
    }
  };

  const handleAddLive = async (live: Omit<LiveEvent, 'id'>) => {
    if (!requireMutationReady()) return;
    try {
      const created = await createLiveInSupabase({
        ...live,
        memo: live.memo ?? '',
      });
      if (!created) {
        setBannerError('ライブの保存に失敗しました。ログイン状態と権限を確認してください。');
        alert('ライブの保存に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      setDataset((prev) => ({ ...prev, lives: [created, ...prev.lives] }));
    } catch (err) {
      const msg = getErrorMessage(err, 'ライブ保存中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleDeleteLive = async (liveId: string) => {
    if (!requireMutationReady()) return;
    try {
      const ok = await deleteLiveInSupabase(liveId);
      if (!ok) {
        setBannerError('ライブの削除に失敗しました。ログイン状態と権限を確認してください。');
        alert('ライブの削除に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      setDataset((prev) => ({
        ...prev,
        lives: prev.lives.filter((l) => l.id !== liveId),
        setlistEntries: prev.setlistEntries.filter((e) => e.live_id !== liveId),
      }));
    } catch (err) {
      const msg = getErrorMessage(err, 'ライブ削除中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleAddSetlistEntry = async (entry: Omit<SetlistEntry, 'id'>) => {
    if (!requireMutationReady()) return;
    try {
      const created = await createSetlistEntryInSupabase(entry);
      if (!created) {
        setBannerError('セトリの保存に失敗しました。ログイン状態と権限を確認してください。');
        alert('セトリの保存に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      setDataset((prev) => ({
        ...prev,
        setlistEntries: [...prev.setlistEntries, created],
      }));
    } catch (err) {
      const msg = getErrorMessage(err, 'セトリ保存中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleDeleteSetlistEntry = async (entryId: string) => {
    if (!requireMutationReady()) return;
    try {
      const ok = await deleteSetlistEntryInSupabase(entryId);
      if (!ok) {
        setBannerError('セトリの削除に失敗しました。ログイン状態と権限を確認してください。');
        alert('セトリの削除に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      setDataset((prev) => ({
        ...prev,
        setlistEntries: prev.setlistEntries.filter((e) => e.id !== entryId),
      }));
    } catch (err) {
      const msg = getErrorMessage(err, 'セトリ削除中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleReorderSetlist = async (
    liveId: string,
    entryId: string,
    direction: 'up' | 'down'
  ) => {
    if (!requireMutationReady()) return;
    const liveEntries = dataset.setlistEntries
      .filter((e) => e.live_id === liveId)
      .slice()
      .sort((a, b) => a.order_no - b.order_no);

    const idx = liveEntries.findIndex((e) => e.id === entryId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= liveEntries.length) return;

    const temp = liveEntries[idx];
    liveEntries[idx] = liveEntries[swapIdx];
    liveEntries[swapIdx] = temp;

    const renumbered = liveEntries.map((item, i) => ({
      ...item,
      order_no: i + 1,
    }));

    try {
      const ok = await reorderSetlistEntriesInSupabase(renumbered);
      if (!ok) {
        setBannerError('順番の保存に失敗しました。ログイン状態と権限を確認してください。');
        alert('順番の保存に失敗しました。Consoleを確認してください。');
        return;
      }

      setBannerError(null);
      const otherEntries = dataset.setlistEntries.filter((e) => e.live_id !== liveId);
      setDataset((prev) => ({
        ...prev,
        setlistEntries: [...otherEntries, ...renumbered],
      }));
    } catch (err) {
      const msg = getErrorMessage(err, '順番保存中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleRestoreDataset = async (imported: ArchiveDataset) => {
    if (!requireMutationReady()) return false;
    try {
      const ok = await restoreArchiveToSupabase(imported);
      if (!ok) {
        setBannerError('復元に失敗しました。ログイン状態・JSON形式・権限を確認してください。');
        alert('復元に失敗しました。JSONの形式とSupabase権限を確認してください。');
        return false;
      }
      setBannerError(null);
      setDataset((prev) => ({
        ...prev,
        lives: imported.lives ?? [],
        setlistEntries: imported.setlistEntries ?? [],
      }));
      return true;
    } catch (err) {
      const msg = getErrorMessage(err, '復元中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
      return false;
    }
  };

  const handleAddSong = async (song: Omit<Song, 'id'>) => {
    if (!requireMutationReady()) return;
    try {
      const created = await createSongInSupabase({
        ...song,
        notes: song.notes ?? '',
      });
      if (!created) {
        setBannerError('曲の保存に失敗しました。ログイン状態と権限を確認してください。');
        alert('曲の保存に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      setDataset((prev) => ({
        ...prev,
        songs: [...prev.songs, created],
      }));
    } catch (err) {
      const msg = getErrorMessage(err, '曲保存中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleDeleteSong = async (songId: string) => {
    if (!requireMutationReady()) return;
    try {
      const ok = await deleteSongInSupabase(songId);
      if (!ok) {
        setBannerError('曲の削除に失敗しました。ログイン状態と権限を確認してください。');
        alert('曲の削除に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      setDataset((prev) => ({
        ...prev,
        songs: prev.songs.filter((s) => s.id !== songId),
      }));
    } catch (err) {
      const msg = getErrorMessage(err, '曲削除中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const handleMergeDuplicateSongs = async (
    keepSongId: string,
    duplicateSongIds: string[]
  ) => {
    if (!requireMutationReady()) return;
    const targets = duplicateSongIds.filter((id) => id && id !== keepSongId);
    if (targets.length === 0) return;

    try {
      const ok = await mergeDuplicateSongsInSupabase(keepSongId, targets);
      if (!ok) {
        setBannerError('重複曲の統合に失敗しました。ログイン状態と権限を確認してください。');
        alert('重複曲の統合に失敗しました。Consoleを確認してください。');
        return;
      }
      setBannerError(null);
      const targetSet = new Set(targets);
      setDataset((prev) => ({
        ...prev,
        songs: prev.songs.filter((s) => !targetSet.has(s.id)),
        setlistEntries: prev.setlistEntries.map((e) =>
          targetSet.has(e.song_id) ? { ...e, song_id: keepSongId } : e
        ),
      }));
    } catch (err) {
      const msg = getErrorMessage(err, '重複曲統合中に通信エラーが発生しました。');
      setBannerError(msg);
      alert(msg);
    }
  };

  const summary = useMemo(() => calculateArchiveSummary(dataset), [dataset]);

  const recentLives = useMemo(
    () =>
      dataset.lives
        .slice()
        .sort((a, b) => b.event_date.localeCompare(a.event_date)),
    [dataset.lives]
  );

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-900 pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div>
            <h1 className="text-sm font-bold tracking-[0.18em] text-slate-900">
              BUMP LIVE ARCHIVE
            </h1>
            <p className="text-[11px] text-slate-500">
              Live &amp; Setlist Log
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                isOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-300 bg-amber-50 text-amber-800'
              }`}
            >
              {isOnline ? 'Online' : 'Offline'}
            </span>
            <span className="rounded-full border border-[#c5dae6] bg-[#eef4f8] px-2.5 py-0.5 text-[10px] font-semibold text-[#2b5876]">
              {session ? 'Signed in' : 'Archive'}
            </span>
            <button
              type="button"
              onClick={() => void loadArchive(true)}
              disabled={!isOnline || isSyncing}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {isSyncing ? '更新中...' : '再読込'}
            </button>
            {session ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                ログアウト
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowLoginModal(true)}
                className="rounded-md bg-[#2b5876] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95"
              >
                ログイン
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 space-y-4">
        {bannerError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="shrink-0 rounded px-1.5 py-0.5 font-semibold text-amber-800 hover:bg-amber-100"
            >
              閉じる
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            summary={summary}
            recentLives={recentLives}
            onNavigateLive={() => setActiveTab('live')}
          />
        )}
        {activeTab === 'live' && (
          <LiveView
            lives={recentLives}
            songs={dataset.songs}
            setlistEntries={dataset.setlistEntries}
            onAddLive={handleAddLive}
            onDeleteLive={handleDeleteLive}
            onAddSetlistEntry={handleAddSetlistEntry}
            onDeleteSetlistEntry={handleDeleteSetlistEntry}
            onReorderSetlist={handleReorderSetlist}
          />
        )}
        {activeTab === 'songs' && (
          <SongsView
            songStats={summary.songStats}
            songs={dataset.songs}
            setlistEntries={dataset.setlistEntries}
            onAddSong={handleAddSong}
            onDeleteSong={handleDeleteSong}
            onMergeDuplicateSongs={handleMergeDuplicateSongs}
          />
        )}
        {activeTab === 'stats' && (
          <StatsView
            summary={summary}
            songs={dataset.songs}
            lives={dataset.lives}
            setlistEntries={dataset.setlistEntries}
          />
        )}
        {activeTab === 'more' && (
          <MoreView dataset={dataset} onRestoreDataset={handleRestoreDataset} />
        )}
      </main>

      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="relative w-full max-w-sm">
            <button
              type="button"
              onClick={() => setShowLoginModal(false)}
              className="absolute right-3 top-3 z-10 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600 hover:bg-slate-200"
            >
              閉じる
            </button>
            <LoginView />
          </div>
        </div>
      )}

      <BottomNav activeTab={activeTab} onSelect={setActiveTab} />
    </div>
  );
}

export default App;