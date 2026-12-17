import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  Clock3,
  ListChecks,
  Map,
  Quote,
  Shield,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
} from 'lucide-react';
import { BackToLineups } from '@/components/back-to-lineups';
import { BattleMode } from '@/components/battle-mode';
import { BoardView } from '@/components/board-view';
import { CompareButton } from '@/components/compare-button';
import { GameImage } from '@/components/game-image';
import { LineupActions } from '@/components/lineup-actions';
import { buildBattleModeData } from '@/lib/battle-mode';
import { StageSection } from '@/components/stage-section';
import { LineupDetailSide } from '@/components/lineup-detail-side';
import { TierBadge } from '@/components/tier-badge';
import type { ShareImagePayload } from '@/components/share-image-button';
import { getAllLineupParams, getLineup } from '@/lib/data';
import {
  TRAIT_COLOR_LABEL,
  cleanText,
  formatTimeText,
  gameVersionText,
  splashUrl,
  traitLevelSummary,
} from '@/lib/display';
import { computeTraits } from '@/lib/lineup-search';

export async function generateStaticParams() {
  return getAllLineupParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ season: string; lineup: string }>;
}): Promise<Metadata> {
  const { season: seasonSlug, lineup: lineupId } = await params;
  const data = await getLineup(seasonSlug, lineupId);
  if (!data) return { title: '阵容详情' };
  return {
    title: data.lineup.title,
    description: cleanText(data.lineup.guide.early || data.lineup.guide.position || data.lineup.title).slice(0, 140),
  };
}

const GUIDE_ITEMS = [
  { key: 'early', label: '前期过渡', icon: Clock3 },
  { key: 'dTime', label: 'D 牌节奏', icon: TrendingUp },
  { key: 'position', label: '站位要点', icon: Map },
  { key: 'enemy', label: '对位与克制', icon: Swords },
  { key: 'hex', label: '海克斯思路', icon: Sparkles },
  { key: 'equip', label: '装备思路', icon: Shield },
  { key: 'card', label: '搜牌与牌库', icon: ListChecks },
  { key: 'task', label: '任务与节奏', icon: Target },
] as const;

const AUGMENT_TIER: Record<number, string> = { 1: '白银', 2: '黄金', 3: '棱彩' };

export default async function LineupDetailPage({
  params,
}: {
  params: Promise<{ season: string; lineup: string }>;
}) {
  const { season: seasonSlug, lineup: lineupId } = await params;
  const data = await getLineup(seasonSlug, lineupId);
  if (!data) notFound();
  const { season, lineup } = data;

  const activeTraits = computeTraits(lineup.board, season)
    .filter((row) => row.activeIndex >= 0)
    .sort((a, b) => {
      const aNamed = lineup.title.includes(a.trait.name) ? 1 : 0;
      const bNamed = lineup.title.includes(b.trait.name) ? 1 : 0;
      return bNamed - aNamed || b.count - a.count || b.color - a.color;
    });
  const coreUnits = lineup.board
    .filter((unit) => lineup.carries.includes(unit.hero) || unit.items.length > 0)
    .sort(
      (a, b) =>
        Number(lineup.carries.includes(b.hero)) - Number(lineup.carries.includes(a.hero)) ||
        b.items.length - a.items.length,
    );
  const shareItemIds = new Set<string>();
  for (const unit of coreUnits) {
    for (const itemId of unit.items.length ? unit.items : lineup.carries.includes(unit.hero) ? lineup.carryMain : []) {
      if (season.items[itemId]) shareItemIds.add(itemId);
    }
  }
  const shareCoreItems = [...shareItemIds].slice(0, 5).map((itemId) => season.items[itemId]);
  const recommendedAugments = lineup.hexRec.map((id) => season.augments[id]).filter(Boolean);
  const alternativeAugments = lineup.hexAlt.map((id) => season.augments[id]).filter(Boolean);
  const sharePayload: ShareImagePayload = {
    seasonCode: season.seasonCode,
    seasonName: season.name,
    lineup: {
      name: lineup.name || lineup.title,
      title: lineup.title,
      quality: lineup.quality,
      tagName: lineup.tagName,
      authorName: lineup.author?.name || '官方阵容',
      version: lineup.version,
      shareCode: lineup.shareCode,
      guide: {
        dTime: cleanText(lineup.guide.dTime).slice(0, 420),
        early: cleanText(lineup.guide.early).slice(0, 300),
        position: cleanText(lineup.guide.position).slice(0, 180),
        equip: cleanText(lineup.guide.equip).slice(0, 180),
      },
    },
    board: lineup.board.map((unit) => {
      const hero = season.heroes[unit.hero];
      return {
        name: hero.name,
        pic: hero.pic,
        cost: hero.cost,
        r: unit.r,
        c: unit.c,
        carry: lineup.carries.includes(unit.hero) || Boolean(unit.carry),
        items: unit.items
          .map((itemId) => season.items[itemId])
          .filter(Boolean)
          .map((item) => ({ name: item.name, pic: item.pic })),
      };
    }),
    traits: activeTraits.slice(0, 6).map((row) => ({
      name: row.trait.name,
      pic: row.trait.pic,
      color: row.color,
      count: row.count,
    })),
    coreItems: shareCoreItems.map((item) => ({ name: item.name, pic: item.pic })),
    hexRec: recommendedAugments.map((augment) => ({ name: augment.name, icon: augment.icon, level: augment.level })),
    hexAlt: alternativeAugments.map((augment) => ({ name: augment.name, icon: augment.icon, level: augment.level })),
  };
  const guides = GUIDE_ITEMS.map((item) => ({
    ...item,
    text: cleanText(lineup.guide[item.key]),
  })).filter((item) => item.text);
  const bannerCarry = season.heroes[lineup.carries[0]] || season.heroes[lineup.board[0]?.hero];
  const bannerSplash = splashUrl(season, bannerCarry);
  const hasExtraInfo =
    lineup.carryMain.length ||
    lineup.carryBackup.length ||
    lineup.equipOrder.length ||
    recommendedAugments.length ||
    alternativeAugments.length ||
    lineup.three.length ||
    lineup.replace.length;

  return (
    <div className="detail-page">
      <div className="detail-topline">
        <BackToLineups seasonSlug={season.slug} />
        <span>
          {season.seasonCode} {season.name} · 官方攻略
        </span>
      </div>

      <header className="detail-banner">
        {bannerSplash ? (
          <div className="detail-banner-bg" style={{ backgroundImage: `url(${bannerSplash})` }} aria-hidden="true" />
        ) : null}
        <div className="detail-banner-in">
          <div className="detail-banner-main">
            <div className="detail-title-row">
              <TierBadge tier={lineup.quality} />
              <span className="detail-banner-pill">官方攻略</span>
              {lineup.tagName ? <span className="detail-banner-pill">{lineup.tagName}</span> : null}
              {lineup.version ? (
                <span
                  className="detail-banner-pill"
                  title={`攻略数据对应官方游戏版本 v${lineup.version}`}
                >
                  {gameVersionText(lineup.version)}
                </span>
              ) : null}
            </div>
            <h1>{lineup.name || lineup.title}</h1>
            {lineup.sub ? <p className="detail-banner-sub">{lineup.sub}</p> : null}
            <div className="detail-banner-traits">
              {activeTraits.slice(0, 6).map((row) => (
                <span className={`trait-chip trait-c${row.color}`} key={row.trait.id} data-tip={`trait:${row.trait.id}`}>
                  <span className="trait-chip-icon">
                    <GameImage src={row.trait.pic} alt={row.trait.name} className="trait-chip-img" fallback={row.trait.name} />
                  </span>
                  <b>{row.count}</b>
                  <span>{row.trait.name}</span>
                </span>
              ))}
            </div>
            <div className="detail-meta">
              <span className="detail-author">
                {lineup.author?.img ? (
                  <GameImage src={lineup.author.img} alt={lineup.author.name} fallback={lineup.author.name} />
                ) : null}
                {lineup.author?.name || '官方阵容'}
              </span>
              <span>
                <Clock3 size={14} /> 攻略更新于 {formatTimeText(lineup.time)}
              </span>
              <span
                title={`官方阵容资料更新：${formatTimeText(season.lineupTime)} · 官方棋子/装备数据更新：${formatTimeText(season.chessTime)}`}
              >
                资料库同步于 {formatTimeText(season.fetchedAt)}
              </span>
            </div>
          </div>
          <div className="detail-banner-actions">
            <LineupActions
              seasonSlug={season.slug}
              lineupId={lineup.id}
              lineupName={lineup.name || lineup.title}
              shareCode={lineup.shareCode}
              sharePayload={sharePayload}
            />
            <div className="detail-extra-actions">
              <CompareButton
                seasonSlug={season.slug}
                lineupId={lineup.id}
                title={lineup.name || lineup.title}
                variant="button"
              />
              <BattleMode data={buildBattleModeData(season, lineup)} />
            </div>
          </div>
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          <StageSection
            season={{ heroes: season.heroes, traits: season.traits, items: season.items }}
            lineup={lineup}
          />
          <LineupDetailSide season={season} lineup={lineup} />
        </div>

        <aside className="detail-side detail-guide-side">
          {guides.length ? (
            <section className="panel detail-guides">
              <div className="section-head">
                <div>
                  <h2>官方运营攻略</h2>
                </div>
              </div>
              <div className="guide-grid">
                {guides.map(({ key, label, text, icon: Icon }) => (
                  <article className={key === 'dTime' ? 'guide-card guide-card-wide' : 'guide-card'} key={key}>
                    <div className="guide-card-head">
                      <span className="guide-icon"><Icon size={17} /></span>
                      <h3>{label}</h3>
                    </div>
                    <p>{text}</p>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </aside>
      </div>

      <div className="detail-source-note">
        <Quote size={14} />
        <p>
          本页阵容、图标与攻略文字均来自腾讯《金铲铲之战》官方资料库
          {season.sourceUrls.lineup ? (
            <>
              （
              <a href={season.sourceUrls.lineup} target="_blank" rel="noopener noreferrer">
                官方阵容数据文件 <ArrowUpRight size={11} />
              </a>
              ）
            </>
          ) : null}
          。本站仅做结构化展示与计算：攻略更新于 {formatTimeText(lineup.time)}，对应{gameVersionText(lineup.version)}；本机资料库同步于{' '}
          {formatTimeText(season.fetchedAt)}（官方阵容资料更新 {formatTimeText(season.lineupTime)}）。
        </p>
      </div>
    </div>
  );
}
