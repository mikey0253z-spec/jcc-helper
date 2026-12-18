'use client';

import { useState } from 'react';
import { Check, Copy, Flag, Star } from 'lucide-react';
import clsx from 'clsx';
import { useToast, useUserData } from './providers';
import { ShareImageButton, type ShareImagePayload } from './share-image-button';
import {
  CODE_COPY_FAILURE,
  CODE_COPY_SUCCESS,
  copyText,
  formatCodeText,
} from '@/lib/official-codes';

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
    const ok = await copyText(formatCodeText(shareCode));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast(CODE_COPY_SUCCESS, 'success');
    } else {
      toast(CODE_COPY_FAILURE, 'error');
    }
  }

  return (
    <div className="lineup-actions">
      {shareCode ? (
        <button
          type="button"
          className="btn btn-primary"
          onClick={copyCode}
          title="复制后在掌上英雄联盟 App 查看并应用阵容"
          aria-label={copied ? '已复制掌盟阵容码' : `复制 ${lineupName} 的掌盟阵容码`}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          <span>{copied ? '已复制' : '复制掌盟阵容码'}</span>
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
