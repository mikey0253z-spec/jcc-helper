'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, Plus, Search, X } from 'lucide-react';
import type { RecSeason } from '@/lib/recommend';
import { useFocusTrap } from '@/lib/use-focus-trap';
import { textMatches } from '@/lib/lineup-search';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { useDebouncedValue } from './recommend-pickers';

/** 挑选本局预定阵容的弹窗（最多 4 套，保留原有「带入我的预定」）。 */
export function PlanPickerModal({
  season,
  selectedIds,
  onToggle,
  onLoadMyPlans,
  onClose,
}: {
  season: RecSeason;
  selectedIds: string[];
  onToggle: (id: string) => void;
  onLoadMyPlans: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 140);
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, modalRef);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [onClose]);

  const candidates = useMemo(() => {
    const q = debouncedQuery.trim();
    return season.lineups.filter(
      (lineup) =>
        !q ||
        textMatches(lineup.title, q) ||
        textMatches(lineup.name, q) ||
        lineup.board.some((unit) => textMatches(season.heroes[unit.hero]?.name || '', q)),
    );
  }, [debouncedQuery, season]);

  return (
    <div
      className="modal-backdrop rec-plan-backdrop"
      role="presentation"
      onMouseDown={() => onClose()}
    >
      <div
        ref={modalRef}
        className="modal-card rec-plan-modal"
        role="dialog"
        aria-modal="true"
        aria-label="挑选本局预定阵容"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="modal-x" onClick={onClose} aria-label="关闭" autoFocus>
          <X size={18} />
        </button>
        <div className="rec-plan-modal-head">
          <div>
            <h2>挑选本局预定阵容</h2>
            <p>最多 4 套；已预定 {selectedIds.length}/4</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            完成
          </button>
        </div>
        <div className="rec-plan-top">
          <div className="search-box rec-search">
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜阵容名或英雄，挑选本局想走的阵容"
              aria-label="搜索预定阵容"
            />
          </div>
          <button type="button" className="btn btn-sm" onClick={onLoadMyPlans}>
            带入我的预定
          </button>
        </div>
        <div className="rec-plan-list rec-plan-modal-list">
          {candidates.map((lineup) => {
            const active = selectedIds.includes(lineup.id);
            const carryId = lineup.carries[0] || lineup.board[0]?.hero;
            const carry = carryId ? season.heroes[carryId] : null;
            return (
              <button
                key={lineup.id}
                type="button"
                className={clsx('rec-plan-row', active && 'is-on')}
                onClick={() => onToggle(lineup.id)}
                aria-pressed={active}
              >
                <TierBadge tier={lineup.quality} label={false} />
                <span className="rec-plan-avatar">
                  <GameImage src={carry?.pic} alt={carry?.name || ''} fallback={carry?.name || '?'} />
                </span>
                <span className="rec-plan-row-name">
                  <b title={lineup.name || lineup.title}>{lineup.name || lineup.title}</b>
                  <em>
                    {lineup.tagName || '官方攻略'}
                    {carry ? ` · ${carry.name}` : ''}
                  </em>
                </span>
                <span className={clsx('rec-plan-check', active && 'is-on')}>
                  {active ? <Check size={13} /> : <Plus size={13} />}
                </span>
              </button>
            );
          })}
          {candidates.length === 0 ? <p className="rec-empty-hint">没有匹配的官方阵容</p> : null}
        </div>
        <p className="rec-picker-hint">
          预定后可切换「往预定靠」只在预定的阵容内排序；评分规则不变，选 2 套以上还能看共同需求。
        </p>
      </div>
    </div>
  );
}
