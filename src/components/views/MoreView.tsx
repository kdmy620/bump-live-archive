import { useRef, useState } from 'react';
import type { ArchiveDataset } from '../../types/archive';

interface MoreViewProps {
  dataset: ArchiveDataset;
  onRestoreDataset: (imported: ArchiveDataset) => Promise<boolean>;
}

export function MoreView({ dataset, onRestoreDataset }: MoreViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoring, setRestoring] = useState(false);

  const handleExport = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      lives: dataset.lives,
      setlistEntries: dataset.setlistEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bump-live-archive-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ArchiveDataset>;
      if (!Array.isArray(parsed.lives) || !Array.isArray(parsed.setlistEntries)) {
        alert('JSONの形式が正しくありません（lives / setlistEntries が必要です）。');
        return;
      }

      const ok = window.confirm(
        `現在のライブ・セトリを上書きして復元しますか？\n（取込件数: ライブ ${parsed.lives.length}件 / セトリ ${parsed.setlistEntries.length}曲）`
      );
      if (!ok) return;

      setRestoring(true);
      const merged: ArchiveDataset = {
        ...dataset,
        lives: parsed.lives,
        setlistEntries: parsed.setlistEntries,
      };
      const done = await onRestoreDataset(merged);
      if (done) {
        alert('復元が完了しました。');
      }
    } catch {
      alert('JSONファイルの読み込みに失敗しました。');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-slate-900">データバックアップ</h2>
        <p className="text-xs leading-relaxed text-slate-600">
          誤削除や移行に備えて、ライブ履歴とセトリを JSON で保存・復元できます。
          共有フォルダには置かず、手元の端末や個人クラウドに保管してください。
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleExport}
            className="flex-1 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            JSONをダウンロード
          </button>

          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
          >
            {restoring ? '復元中...' : 'JSONから復元'}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="hidden"
        />
      </section>
    </div>
  );
}