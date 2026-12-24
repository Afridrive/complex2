import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CornerDownLeft, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  shortcut?: string;
  onSelect: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function CommandPalette({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: CommandPaletteItem[];
}) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return items;
    return items.filter((item) => {
      const haystack = normalizeSearch(
        `${item.label} ${item.group} ${item.keywords || ''}`,
      );
      return haystack.includes(q);
    });
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (filtered.length === 0) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const chosen = filtered[activeIndex];
        if (chosen) {
          onClose();
          chosen.onSelect();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filtered, onClose, open]);

  if (!open) return null;

  const grouped = new Map<string, Array<{ item: CommandPaletteItem; index: number }>>();
  filtered.forEach((item, index) => {
    const existing = grouped.get(item.group) || [];
    existing.push({ item, index });
    grouped.set(item.group, existing);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Quick navigation' : 'Navigation rapide'}
      data-testid="command-palette-dialog"
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4 no-print"
    >
      <div
        className="fixed inset-0 bg-[#0F1413]/65 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--rm-border)]">
          <Search className="w-4 h-4 text-[var(--rm-ink-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Jump to a module, page or action…'
                : 'Aller vers un module, une page ou une action…'
            }
            data-testid="command-palette-input"
            className="flex-1 bg-transparent text-sm text-[var(--rm-ink)] placeholder:text-[var(--rm-ink-muted)] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Fermer'}
            className="p-1.5 rounded-lg text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] hover:bg-[var(--rm-surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--rm-ink-muted)]">
              {isEn
                ? `No match for “${query}”.`
                : `Aucun résultat pour « ${query} ».`}
            </p>
          ) : (
            Array.from(grouped.entries()).map(([groupName, entries]) => (
              <div key={groupName} className="space-y-1">
                <p className="px-3 pt-1 text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                  {groupName}
                </p>
                {entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => {
                        onClose();
                        item.onSelect();
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1F6F5C]/12 text-[#1F6F5C] dark:text-[#56C0A6]'
                          : 'text-[var(--rm-ink)] hover:bg-[var(--rm-surface-hover)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#1F6F5C] dark:text-[#56C0A6]' : 'text-[var(--rm-ink-muted)]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {typeof item.badge === 'number' && item.badge > 0 && (
                          <span className="font-mono text-[11px] font-bold text-[#1F6F5C] dark:text-[#56C0A6] tabular-nums">
                            {item.badge}
                          </span>
                        )}
                        {active ? (
                          <CornerDownLeft className="w-3.5 h-3.5 text-[#1F6F5C] dark:text-[#56C0A6]" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--rm-ink-muted)] opacity-50" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--rm-border)] bg-[var(--rm-surface-muted)] flex items-center justify-between gap-4 text-[11px] text-[var(--rm-ink-muted)]">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono font-semibold text-[var(--rm-ink)]">↑↓</kbd>{' '}
              {isEn ? 'navigate' : 'naviguer'}
            </span>
            <span>
              <kbd className="font-mono font-semibold text-[var(--rm-ink)]">↵</kbd>{' '}
              {isEn ? 'open' : 'ouvrir'}
            </span>
            <span>
              <kbd className="font-mono font-semibold text-[var(--rm-ink)]">Esc</kbd>{' '}
              {isEn ? 'close' : 'fermer'}
            </span>
          </div>
          <span className="font-mono tabular-nums">
            {filtered.length} {isEn ? 'items' : 'éléments'}
          </span>
        </div>
      </div>
    </div>
  );
}
