'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight, Flag, Sparkles } from 'lucide-react';
import type { ProfileLineup, ProfileSeasonPayload } from '@/lib/profile';
import { GameImage } from './game-image';

export const PROFILE_MAX_PLANS = 4;

export function ProfileBattlePlans({
  profile,
  plans,
}: {
  profile: ProfileSeasonPayload;
  plans: ProfileLineup[];
}) {
  const plansHref = `/favorites?season=${encodeURIComponent(profile.slug)}&tab=plans`;
  const recommendHref = `/recommend?season=${encodeURIComponent(profile.slug)}&mode=plan`;

  return (
    <section className="pc-card pc-plans-card" aria-label="本局预定">
      <header className="pc-card-head pc-plans-head">
        <h2>本局预定</h2>
        <span className="pc-plans-count">
          <b>{plans.length}</b>
          <i>/ {PROFILE_MAX_PLANS}</i>
        </span>
        <Link href={plansHref} className="pc-card-more">
          管理 <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </header>

      {plans.length ? (
        <>
          <div className="pc-plan-list">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
          <Link href={recommendHref} className="pc-rec-btn">
            <Sparkles size={18} aria-hidden="true" />
            开始智能推荐
          </Link>
          <p className="pc-rec-note">根据手牌，从这 {plans.length} 套阵容中推荐</p>
        </>
      ) : (
        <div className="pc-empty pc-empty-plans">
          <span className="pc-empty-icon"><Flag size={26} /></span>
          <b>还没有预定本局阵容</b>
          <p>在阵容库或详情页点「预定」，这里会展示本局要走的阵容，并可在智能推荐中只看预定。</p>
          <Link href={`/lineups?season=${encodeURIComponent(profile.slug)}`} className="pc-empty-btn">
            去预定阵容 <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  );
}

function PlanCard({ plan }: { plan: ProfileLineup }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [plan.splash]);

  return (
    <Link href={plan.href} className="pc-plan-card">
      {plan.splash && !imageFailed ? (
        <span className="pc-plan-media" aria-hidden="true">
          {/* 官方英雄原画；加载失败时保留深色渐变兜底 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={plan.splash}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImageFailed(true)}
          />
        </span>
      ) : null}
      <span className="pc-plan-shade" aria-hidden="true" />
      <span className="pc-plan-content">
        <b className="pc-plan-name">{plan.name}</b>
        <span className="pc-plan-items">
          {plan.items.length ? (
            plan.items.map((item) => (
              <span key={item.id} className="pc-plan-item" data-tip={`equip:${item.id}`}>
                <GameImage src={item.pic} alt={item.name} fallback={item.name} />
              </span>
            ))
          ) : (
            <span className="pc-plan-noitem">官方暂无主C装备</span>
          )}
        </span>
      </span>
    </Link>
  );
}
