'use client';

import { useState } from 'react';
import { Check, Copy, Flag, Star } from 'lucide-react';
import clsx from 'clsx';
import { useToast, useUserData } from './providers';
import { ShareImageButton, type ShareImagePayload } from './share-image-button';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 回退到 execCommand */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function LineupActions({
  seasonSlug,
  lineupId,
  lineupName,
  shareCode,
  sharePayload,
}: {
  seasonSlug: string;
  lineupId: string;
  lineupName: string;
  shareCode: string;
  sharePayload: ShareImagePayload;
}) {
  const { toast } = useToast();
  const { isFav, isPlanned, toggleFav, togglePlan } = useUserData();
  const [copied, setCopied] = useState(false);
  const fav = isFav(seasonSlug, lineupId);
  const planned = isPlanned(seasonSlug, lineupId);

  async function copyCode() {
    if (!shareCode) return;
    const ok = await copyToClipboard(shareCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast('已复制官方阵容码，到游戏内「阵容 → 导入」使用', 'success');
    } else {
      toast('复制没有成功，请手动选择阵容码复制', 'error');
    }
  }

  return (
    <div className="lineup-actions">
      {shareCode ? (
        <button type="button" className="btn btn-primary" onClick={copyCode} title="复制后到游戏里「阵容 → 导入」">
          {copied ? <Check size={16} /> : <Copy size={16} />}
          <span>{copied ? '已复制' : '复制官方阵容码'}</span>
          <code className="lineup-copy-code">{shareCode}</code>
        </button>
      ) : null}
      <button
        type="button"
        className={clsx('btn', planned && 'is-active-plan')}
        onClick={() => togglePlan(seasonSlug, lineupId, '预定阵容')}
        title={planned ? '取消本局预定（不影响收藏）' : '预定：标记本局要走的阵容，智能推荐可只在预定里看；与收藏无关'}
      >
        <Flag size={15} fill={planned ? 'currentColor' : 'none'} /> {planned ? '已预定' : '预定本局'}
      </button>
      <ShareImageButton payload={sharePayload} />
      <button
        type="button"
        className={clsx('btn', fav && 'is-active-fav')}
        onClick={() => toggleFav(seasonSlug, lineupId, '收藏')}
        title={fav ? '取消收藏（不影响本局预定）' : '收藏：保存到「我的收藏」，与预定无关'}
      >
        <Star size={15} fill={fav ? 'currentColor' : 'none'} /> {fav ? '已收藏' : '收藏'}
      </button>
    </div>
  );
}
