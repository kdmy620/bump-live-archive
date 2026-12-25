import type { TabKey } from '../types/archive';

interface BottomNavProps {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
}

const NAV_ITEMS: { key: TabKey; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'live', label: 'Live' },
  { key: 'songs', label: 'Songs' },
  { key: 'stats', label: 'Stats' },
  { key: 'more', label: 'More' },
];

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="メインナビゲーション"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur"
    >
      <div className="mx-auto grid max-w-3xl grid-cols-5 px-2 py-1.5">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect(item.key)}
              className={`relative flex flex-col items-center justify-center rounded-xl py-2 text-xs transition ${
                isActive
                  ? 'bg-[#eef4f8] font-bold text-[#2b5876]'
                  : 'font-medium text-slate-500 hover:bg-slate-100/70 hover:text-slate-800'
              }`}
            >
              <span>{item.label}</span>
              {isActive && (
                <span className="mt-1 h-1 w-5 rounded-full bg-[#3b7ea1]" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}