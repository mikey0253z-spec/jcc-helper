'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowRight,
  ChevronDown,
  Clock3,
  Flag,
  Info,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Swords,
  X,
} from 'lucide-react';
import type { Lineup } from '@/lib/types';
import {
  commonNeeds,
  estimateLevel,
  explainCompetitionChange,
  GOLD_BANDS,
  hasHandInput,
  rankLineups,
  roundValue,
  roundsForStage,
  withoutCompetition,
  type HpBand,
  type RecInput,
  type RecSeason,
} from '@/lib/recommend';
import {
  LEVELS,
  makeDefaultInput,
  sanitizeSavedInput,

} from '@/lib/recommend-v2';
import { useToast, useUserData } from './providers';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { AugmentPicker, HeroPicker, ItemPicker } from './recommend-pickers';
import { RecommendSelectedBar } from './recommend-selected-bar';
import { FocusPanel } from './recommend-focus';
import './recommend-focus.css';
import { BattleCard } from './recommend-battle-card';

import { CompetitionInput, CompetitionResult } from './recommend-competition-panel';
import { PlanPickerModal } from './recommend-plan-picker';

type SectionKey = 'heroes' | 'items' | 'augments';
type QuickTab = SectionKey;

function queryAppMain(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>('.app-main');
}

export function RecommendWorkbench({
  season,
  initialPlanId,
  initialLineupId,
  initialMode = '',
  initialPlanMode = false,
}: {
  season: RecSeason & { slug: string; name: string; seasonCode: string; mode: string };
  initialPlanId: string;
  initialLineupId: string;
  initialMode?: '' | 'quick' | 'advanced';
  /** /recommend?mode=plan：等待账号/本机数据准备完成后自动带入当前赛季的有效预定阵容 */
  initialPlanMode?: boolean;
}) {
  const { toast } = useToast();
  const { activePlanIds, authLoading } = useUserData();
  const [input, setInput] = useState<RecInput>(() => makeDefaultInput(initialPlanId));
  const [hydrated, setHydrated] = useState(false);
  const [pane, setPane] = useState<'in' | 'out'>('in');
  const [quickTab, setQuickTab] = useState<QuickTab>('heroes');
  const [boardOpen, setBoardOpen] = useState(initialMode === "advanced");
  const [planOpen, setPlanOpen] = useState(false);
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialLineupId || null);

  const mSwitchRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLElement>(null);
  const pendingGuideScrollRef = useRef(false);
  const scrollPos = useRef<{ in: number; out: number }>({ in: 0, out: 0 });
  const outVisitedRef = useRef(false);
  const storageKey = `yice:rec:v1:${season.slug}`;

  /* ---------- 本地存储：先读取并清洗，hydrated 之后才写入 ---------- */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const saved: unknown = JSON.parse(raw);
        setInput((prev) => sanitizeSavedInput(saved, season, prev));
      }
    } catch {
      /* 忽略损坏的本地存储 */
    }
    setHydrated(true);
  }, [storageKey, season]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(input));
    } catch {
      /* 忽略存储失败 */
    }
  }, [hydrated, input, storageKey]);
  useEffect(() => {
    if (!initialPlanId) return;
    setInput((prev) => {
      if (prev.plannedLineupIds.includes(initialPlanId)) return prev;
      return {
        ...prev,
        plannedLineupIds: [initialPlanId, ...prev.plannedLineupIds].slice(0, 4),
        mode: 'plan',
      };
    });
  }, [initialPlanId]);

  // 从个人中心「开始智能推荐」进入：等本地输入与本机/账号收藏数据准备完成后，
  // 只带入预定阵容并切到预定模式，不改动阶段、英雄、装备、海克斯等已填局面。
  const planRequestHandledRef = useRef(false);
  useEffect(() => {
    if (!initialPlanMode || planRequestHandledRef.current) return;
    if (!hydrated || authLoading) return;
    planRequestHandledRef.current = true;
    const ids = activePlanIds(season.slug)
      .filter((id) => season.lineups.some((lineup) => lineup.id === id))
      .slice(0, 4);
    if (!ids.length) {
      toast('还没有本局预定阵容，可在官方阵容库或详情页点「预定」', 'info');
      return;
    }
    setInput((prev) => ({ ...prev, plannedLineupIds: ids, mode: 'plan' }));
    toast(`已带入 ${ids.length} 套我的预定阵容`, 'success');
  }, [activePlanIds, authLoading, hydrated, initialPlanMode, season, toast]);

  const closePlanPicker = useCallback(() => setShowPlanPicker(false), []);

  /* ---------- 真实计算：两种模式使用同一 RecInput 与同一算法 ---------- */
  const planMode = input.mode === 'plan' && input.plannedLineupIds.length > 0;
  const allRanked = useMemo(() => rankLineups(input, season), [input, season]);
  const ranked = useMemo(
    () =>
      planMode
        ? allRanked.filter((item) => input.plannedLineupIds.includes(item.lineup.id))
        : allRanked,
    [allRanked, planMode, input.plannedLineupIds],
  );
  const locked = allRanked.find(r => r.lineup.id === input.lockedId);
  const selected = locked ?? ranked.find(r => r.lineup.id === selectedId) ?? ranked[0];

  // 点击「本局就玩」后，等作战卡完成渲染，再把右侧独立滚动区定位到作战卡
  useEffect(() => {
    if (!pendingGuideScrollRef.current || !input.lockedId) return;
    pendingGuideScrollRef.current = false;
    const timer = window.setTimeout(() => {
      guideRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [input.lockedId]);
  const alternatives = ranked.filter(r => r !== selected).slice(0,2);
  const best = ranked[0];
  const currentId = selected?.lineup.id || null;
  const hasHand = useMemo(() => hasHandInput(input), [input]);

  const contestedLineups = input.contestedLineupIds || [];
  const contestedHeroes = input.contestedHeroIds || [];
  const hasMarks = contestedLineups.length > 0 || contestedHeroes.length > 0;

  const baseAll = useMemo(
    () => (hasMarks ? rankLineups(withoutCompetition(input), season) : allRanked),
    [allRanked, hasMarks, input, season],
  );
  const baseRanked = useMemo(
    () =>
      planMode
        ? baseAll.filter((item) => input.plannedLineupIds.includes(item.lineup.id))
        : baseAll,
    [baseAll, planMode, input.plannedLineupIds],
  );
  const competitionChange = useMemo(
    () => (hasMarks ? explainCompetitionChange(baseRanked, ranked) : null),
    [baseRanked, hasMarks, ranked],
  );

  const common = useMemo(
    () =>
      planMode && input.plannedLineupIds.length >= 2
        ? commonNeeds(input.plannedLineupIds, input, season)
        : null,
    [input, planMode, season],
  );

  const plannedHeroNames = useMemo(() => {
    const names = new Set<string>();
    input.plannedLineupIds.forEach((id) => {
      const lineup = season.lineups.find((item) => item.id === id);
      lineup?.board.forEach((unit) => {
        const hero = season.heroes[unit.hero];
        if (hero) names.add(hero.name);
      });
    });
    return names;
  }, [input.plannedLineupIds, season]);

  const plannedLineups = input.plannedLineupIds
    .map((id) => season.lineups.find((lineup) => lineup.id === id))
    .filter((lineup): lineup is Lineup => Boolean(lineup));

  const estimatedLevel = input.level || estimateLevel(input.round, input.stage);
  const currentRoundValue = roundValue(input.round);
  const boardSummary = useMemo(() => {
    const parts: string[] = [];
    if (input.stage) parts.push(`${input.stage >= 6 ? '6+' : input.stage} 阶段`);
    if (input.round) parts.push(input.round);
    if (input.level) parts.push(`${input.level} 级`);
    else {
      const estimate = estimateLevel(input.round, input.stage);
      if (estimate) parts.push(`约 ${estimate} 级（估算）`);
    }
    const goldBand = GOLD_BANDS.find((band) => band.value === input.gold)?.label;
    if (goldBand) parts.push(`${goldBand} 金`);
    if (input.hp) parts.push(`血量 ${input.hp}`);
    return parts.join(' · ');
  }, [input.gold, input.hp, input.level, input.round, input.stage]);

  const heroesCount = input.heroes.length;
  const itemsCount = Object.values(input.items).reduce((sum, count) => sum + (count > 0 ? count : 0), 0);
  const augmentsCount = input.augments.length;

  /* ---------- 表单操作 ---------- */
  function patch(partial: Partial<RecInput>) {
    setInput((prev) => ({ ...prev, ...partial }));
  }

  function newRound() {
    if ((hasHand || hasMarks || boardSummary || locked || input.plannedLineupIds.length || input.threeDone.length) &&
        !window.confirm('开始新的一局？本局手牌、预定、目标和局面将清空，收藏保留。')) return;
    setInput(makeDefaultInput(''));
    setSelectedId(null);
    setQuickTab('heroes');
    setBoardOpen(false);
    setPlanOpen(false);
    setPane('in');
    if (initialPlanId || initialLineupId) {
      const url = new URL(location.href);
      url.searchParams.delete('plan');
      url.searchParams.delete('lineup');
      window.history.replaceState(null,'',url);
    }
  }
  function clearBoard() {
    setInput((prev) => ({
      ...prev,
      stage: 0,
      round: '',
      level: 0,
      gold: 0,
      hp: '',
      threeDone: [],
    }));
    toast('已清空局面信息（英雄、装备、海克斯、预定与同行判断保留）', 'info');
  }

  /** 清空手牌：只清 heroes/items/augments，不动阶段等进阶字段。 */
  function clearHand() {
    setInput((prev) => ({
      ...prev,
      heroes: [],
      items: {},
      augments: [],
    }));
    toast('已清空手牌（英雄、装备、海克斯）；阶段等局面信息保留', 'info');
  }

  function toggleStage(stage: number) {
    setInput((prev) => {
      if (prev.stage === stage) return { ...prev, stage: 0, round: '' };
      const keepRound = prev.round && roundsForStage(stage).includes(prev.round) ? prev.round : '';
      return { ...prev, stage, round: keepRound };
    });
  }

  function toggleRound(round: string) {
    patch({ round: input.round === round ? '' : round });
  }

  function toggleLevel(level: number) {
    patch({ level: input.level === level ? 0 : level });
  }

  function toggleGold(gold: number) {
    patch({ gold: input.gold === gold ? 0 : gold });
  }

  function toggleHp(hp: HpBand) {
    patch({ hp: input.hp === hp ? '' : hp });
  }

  function toggleHero(id: string) {
    setInput((prev) => ({
      ...prev,
      heroes: prev.heroes.includes(id)
        ? prev.heroes.filter((item) => item !== id)
        : [...prev.heroes, id],
    }));
  }

  function changeItem(id: string, delta: number) {
    setInput((prev) => {
      const next = { ...prev.items };
      const value = (next[id] || 0) + delta;
      if (value <= 0) delete next[id];
      else next[id] = Math.min(9, value);
      return { ...prev, items: next };
    });
  }

  function toggleAugment(id: string) {
    setInput((prev) => {
      if (prev.augments.includes(id)) {
        return { ...prev, augments: prev.augments.filter((item) => item !== id) };
      }
      if (prev.augments.length >= 3) {
        toast('最多选 3 个海克斯，先移除一个已选海克斯', 'error');
        return prev;
      }
      return { ...prev, augments: [...prev.augments, id] };
    });
  }

  function craftItem(item: (typeof season.items)[string]) {
    if (!item.from.length) return;
    setInput((prev) => {
      const next = { ...prev.items };
      for (const id of item.from) {
        const count = (next[id] || 0) - 1;
        if (count <= 0) delete next[id];
        else next[id] = count;
      }
      next[item.id] = Math.min(9, (next[item.id] || 0) + 1);
      return { ...prev, items: next };
    });
    toast(`已合成 ${item.name}`, 'success');
  }

  /** 本局预定（工作台内，最多 4 套）：只影响「往预定靠」的搜索范围，不改评分权重。 */
  function toggleLocalPlan(id: string) {
    if (input.plannedLineupIds.includes(id)) {
      const next = input.plannedLineupIds.filter((item) => item !== id);
      patch({ plannedLineupIds: next, mode: next.length ? input.mode : 'all' });
      return;
    }
    if (input.plannedLineupIds.length >= 4) {
      toast('本局最多预定 4 套阵容，先取消一套再添加', 'error');
      return;
    }
    patch({ plannedLineupIds: [...input.plannedLineupIds, id], mode: 'plan' });
  }

  function loadMyPlans() {
    const ids = activePlanIds(season.slug)
      .filter((id) => season.lineups.some((lineup) => lineup.id === id))
      .slice(0, 4);
    if (!ids.length) {
      toast('还没有收藏的预定阵容，可在官方阵容库或详情页点「预定」', 'info');
      return;
    }
    patch({ plannedLineupIds: ids, mode: 'plan' });
    toast(`已带入 ${ids.length} 套我的预定阵容`, 'success');
  }

  function toggleThree(name: string) {
    patch({
      threeDone: input.threeDone.includes(name)
        ? input.threeDone.filter((item) => item !== name)
        : [...input.threeDone, name],
    });
  }

  function switchPane(next: 'in' | 'out', scrollResults = false) {
    const main = queryAppMain();
    if (next === pane) {
      if (next === 'out' && scrollResults) {
        resultsRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
      return;
    }
    if (main) scrollPos.current[pane] = main.scrollTop;
    setPane(next);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const scroller = queryAppMain();
        if (!scroller) return;
        if (next === 'in') {
          scroller.scrollTop = scrollPos.current.in;
        } else if (scrollResults && !outVisitedRef.current) {
          // 第一次进入建议面板：定位到结果顶部；之后返回看建议时恢复上次浏览位置。
          resultsRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
        } else {
          scroller.scrollTop = scrollPos.current.out;
        }
        if (next === 'out') outVisitedRef.current = true;
      });
    });
  }
  function preview(id: string | null) {
    setSelectedId(id);
    resultsRef.current?.scrollIntoView({block:'start'});
  }
  const rangeSwitch = (
    <div className="segmented segmented-sm r2-range" role="group" aria-label="推荐范围">
      <button
        type="button"
        className={input.mode === 'plan' ? 'is-on' : ''}
        disabled={!input.plannedLineupIds.length}
        onClick={() => patch({ mode: 'plan' })}
        title={
          input.plannedLineupIds.length
            ? '只在预定的阵容内排序，评分权重不变'
            : '先添加本局预定阵容，才能只看预定阵容'
        }
      >
        <Flag size={13} /> 只看预定
      </button>
      <button
        type="button"
        className={input.mode === 'all' ? 'is-on' : ''}
        onClick={() => patch({ mode: 'all' })}
      >
        <Star size={13} /> 全部阵容
      </button>
    </div>
  );

  return (
    <div className="recommend-page rec-page r2-page yc">
      <div className="yc-bar">
        <h1>智能推荐</h1>
        <button className="link-btn" aria-expanded={planOpen} onClick={()=>setPlanOpen(!planOpen)}>
          <Flag size={15}/> 本局预定 {input.plannedLineupIds.length}/4 <ChevronDown size={15}/>
        </button>
        <button className="btn btn-sm" onClick={newRound}><RotateCcw size={14}/>新的一局</button>
      </div>
      {planOpen && <>
      <section className={clsx('plan-bar panel r2-plan-bar', planOpen && 'is-open')}>
        <div className="r2-plan-row">
          <div className="r2-plan-title">
            <Flag size={15} />
            <h2>
              本局预定 <em>{input.plannedLineupIds.length}/4</em>
            </h2>
          </div>
          <div className="plan-bar-chips r2-plan-chips">
            {plannedLineups.map((lineup) => {
              const carryId = lineup.carries[0] || lineup.board[0]?.hero;
              const carry = carryId ? season.heroes[carryId] : null;
              return (
                <span className="plan-chip r2-plan-chip" key={lineup.id} title={lineup.name || lineup.title}>
                  {carry ? (
                    <span className="plan-chip-avatar">
                      <GameImage src={carry.pic} alt={carry.name} fallback={carry.name} />
                    </span>
                  ) : null}
                  <TierBadge tier={lineup.quality} label={false} />
                  <b>{lineup.name || lineup.title}</b>
                  <button
                    type="button"
                    onClick={() => toggleLocalPlan(lineup.id)}
                    aria-label={`移除预定 ${lineup.name || lineup.title}`}
                    title="移除本局预定"
                  >
                    <X size={12} />
                  </button>
                </span>
              );
            })}
            {!plannedLineups.length ? (
              <span className="plan-empty">未预定；展开后可挑选阵容或带入我的预定</span>
            ) : null}
          </div>
          <div className="r2-plan-actions">
            {rangeSwitch}
            <button
              type="button"
              className="link-btn r2-plan-toggle"
              onClick={() => setPlanOpen((value) => !value)}
              aria-expanded={planOpen}
            >
              {planOpen ? '收起' : '展开'}
            </button>
          </div>
        </div>
        {planOpen ? (
          <div className="r2-plan-body">
            <p>
              「只看预定」只在预定的阵容内排序，不改变原有评分权重；选 2 套以上预定阵容还能看共同需求。
            </p>
            <div className="plan-bar-actions">
              <button type="button" className="link-btn" onClick={loadMyPlans}>
                带入我的预定
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setShowPlanPicker(true)}>
                <Plus size={14} /> 挑选阵容
              </button>
            </div>
          </div>
        ) : null}
      </section>
      </>}

      <div className="m-switch" role="tablist" aria-label="移动端推荐视图" ref={mSwitchRef}>
        <button
          type="button"
          role="tab"
          aria-selected={pane === 'in'}
          className={pane === 'in' ? 'is-on' : ''}
          onClick={() => switchPane('in')}
        >
          <Clock3 size={15} /> 我的手牌
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pane === 'out'}
          className={pane === 'out' ? 'is-on' : ''}
          onClick={() => switchPane('out', true)}
        >
          <Star size={15} /> {locked?'作战卡':'推荐阵容'}

        </button>
      </div>

      <div className="rec-workbench r2-workbench" data-pane={pane} data-mode="quick">
        <aside className="rec-input-col">
          <div className="r2-selected-bar ">
            <RecommendSelectedBar
              season={season}
              input={input}
              onToggleHero={toggleHero}
              onChangeItem={changeItem}
              onToggleAugment={toggleAugment}
              onClearHand={clearHand}
            />
          </div>


            <section className="panel r2-quick-panel">
              <div className="segmented r2-quick-tabs" role="tablist" aria-label="快速筛选类型">
                <button
                  type="button"
                  role="tab"
                  aria-selected={quickTab === 'heroes'}
                  className={quickTab === 'heroes' ? 'is-on' : ''}
                  onClick={() => setQuickTab('heroes')}
                >
                  <Swords size={14} /> 英雄 {heroesCount}
                  {heroesCount ? <em>{heroesCount}</em> : null}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={quickTab === 'items'}
                  className={quickTab === 'items' ? 'is-on' : ''}
                  onClick={() => setQuickTab('items')}
                >
                  <Shield size={14} /> 装备 {itemsCount}
                  {itemsCount ? <em>{itemsCount}</em> : null}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={quickTab === 'augments'}
                  className={quickTab === 'augments' ? 'is-on' : ''}
                  onClick={() => setQuickTab('augments')}
                >
                  <Sparkles size={14} /> 海克斯 {augmentsCount}
                  {augmentsCount ? <em>{augmentsCount}</em> : null}
                </button>
              </div>
              <div className="r2-quick-pickers">
                <div className="r2-quick-picker" hidden={quickTab !== 'heroes'}>
                  <HeroPicker plannedHeroNames={plannedHeroNames} allowPlanFilter season={season} selected={input.heroes} onToggle={toggleHero} />
                </div>
                <div className="r2-quick-picker" hidden={quickTab !== 'items'}>
                  <ItemPicker season={season} items={input.items} onChange={changeItem} onCraft={craftItem} />
                </div>
                <div className="r2-quick-picker" hidden={quickTab !== 'augments'}>
                  <AugmentPicker
                    season={season}
                    selected={input.augments}
                    onToggle={toggleAugment}
                    plannedLineupIds={input.plannedLineupIds}
                  />
                </div>
              </div>
            </section>
              <section className="panel r2-board-panel">
                <div className="r2-board-head">
                  <button
                    type="button"
                    className="r2-board-toggle"
                    onClick={() => setBoardOpen((value) => !value)}
                    aria-expanded={boardOpen}
                  >
                    <span className="r2-section-icon">
                      <Clock3 size={16} />
                    </span>
                    <b>补充对局信息</b>
                    <span className="r2-board-summary" title={boardSummary}>
                      {boardSummary || '阶段、等级、金币、血量'}
                    </span>
                    <ChevronDown size={16} className={clsx('rec-chevron', boardOpen && 'is-open')} />
                  </button>
                  <button type="button" className="link-btn" onClick={clearBoard}>
                    清空局面
                  </button>
                </div>
                {boardOpen ? (
                  <div className="r2-board-body">
                    <div className="r2-block">
                      <div className="r2-block-label">
                        <span>阶段</span>
                        <em>官方攻略的节奏按阶段与回合展开</em>
                      </div>
                      <div className="r2-chip-row">
                        {[1, 2, 3, 4, 5, 6].map((stage) => (
                          <button
                            key={stage}
                            type="button"
                            className={clsx('r2-chip-btn', input.stage === stage && 'is-on')}
                            onClick={() => toggleStage(stage)}
                            aria-pressed={input.stage === stage}
                          >
                            {stage === 6 ? '6+' : stage} 阶段
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="r2-block">
                      <div className="r2-block-label">
                        <span>回合</span>
                        <em>{input.round ? `当前 ${input.round}` : '再点一次已选项可取消'}</em>
                      </div>
                      {input.stage ? (
                        <div className="r2-chip-row r2-round-row">
                          {roundsForStage(input.stage).map((round) => (
                            <button
                              key={round}
                              type="button"
                              className={clsx('r2-chip-btn is-small', input.round === round && 'is-on')}
                              onClick={() => toggleRound(round)}
                              aria-pressed={input.round === round}
                            >
                              {round}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="r2-picker-hint">先在输入区选择当前阶段，回合按钮会显示在这里。</p>
                      )}
                    </div>
                    <div className="r2-block">
                      <div className="r2-block-label">
                        <span>等级</span>
                        <em>
                          {input.level
                            ? `当前 ${input.level} 级`
                            : estimatedLevel
                              ? `未选，按回合估 ${estimatedLevel} 级`
                              : '未选，按回合估算'}
                        </em>
                      </div>
                      <div className="r2-chip-row">
                        {LEVELS.filter((level) => level > 0).map((level) => (
                          <button
                            key={level}
                            type="button"
                            className={clsx('r2-chip-btn is-small', input.level === level && 'is-on')}
                            onClick={() => toggleLevel(level)}
                            aria-pressed={input.level === level}
                          >
                            {level} 级
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="r2-block">
                      <div className="r2-block-label">
                        <span>金币</span>
                        <em>按当前经济区间估算</em>
                      </div>
                      <div className="r2-chip-row">
                        {GOLD_BANDS.map((band) => (
                          <button
                            key={band.value}
                            type="button"
                            className={clsx('r2-chip-btn is-small', input.gold === band.value && 'is-on')}
                            onClick={() => toggleGold(band.value)}
                            aria-pressed={input.gold === band.value}
                          >
                            {band.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="r2-block">
                      <div className="r2-block-label">
                        <span>血量</span>
                        <em>低血量会影响作战卡建议</em>
                      </div>
                      <div className="r2-chip-row">
                        {(
                          [
                            ['80+', '80+'],
                            ['60-80', '60–80'],
                            ['40-60', '40–60'],
                            ['20-40', '20–40'],
                            ['<20', '<20'],
                          ] as [HpBand, string][]
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            className={clsx('r2-chip-btn is-small', input.hp === value && 'is-on')}
                            onClick={() => toggleHp(value)}
                            aria-pressed={input.hp === value}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>

              <CompetitionInput season={season} input={input} onPatch={patch} />
        </aside>

        <div className="rec-results-col" ref={resultsRef}>
          {selected && <FocusPanel season={season} input={input} selected={selected}
            locked={!!locked} alternatives={alternatives} ranked={ranked}
            onHero={toggleHero} onPreview={preview} onPlan={toggleLocalPlan}
            onLock={lockedId => {
              pendingGuideScrollRef.current = Boolean(lockedId);
              patch({lockedId});
              setSelectedId(null);
              // 锁定后直接显示作战卡（不再折叠），由上面的 effect 在渲染完成后把右侧滚动区定位到作战卡
            }} />}
          {locked && selected && (
            <section className="yc-guide" ref={guideRef}>
              <BattleCard
                season={season}
                lineup={selected.lineup}
                analysis={selected}
                input={input}
                best={best}
                onToggleThree={toggleThree}
                currentRoundValue={currentRoundValue}
              />
            </section>
          )}
          {hasMarks && best && !locked && <CompetitionResult season={season} ranked={ranked} best={best} change={competitionChange} hasHand={hasHand}/>}
          {common ? (
            <section className="panel r2-common-card">
              <div className="r2-sec-head">
                <h3>几套预定的共同需求</h3>
                <span>
                  {common.lineups} 套阵容 · 优先拿通用的英雄与散件，转阵更顺
                </span>
              </div>
              {common.heroNeeds.length ? (
                <div className="r2-common-row">
                  <span>共同英雄</span>
                  <div className="r2-common-chips">
                    {common.heroNeeds.slice(0, 10).map((item) => {
                      const hero = season.heroes[item.heroId];
                      return hero ? (
                        <span
                          className={clsx('r2-common-chip', item.owned && 'is-owned')}
                          key={item.heroId}
                          title={`${hero.name} · 出现在 ${item.n} 套预定阵容`}
                        >
                          <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                          <b>{hero.name}</b>
                          <em>×{item.n}</em>
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
              ) : null}
              {common.componentNeeds.length ? (
                <div className="r2-common-row">
                  <span>共同散件</span>
                  <div className="r2-common-chips">
                    {common.componentNeeds.slice(0, 10).map((item) => {
                      const component = season.items[item.itemId];
                      return component ? (
                        <span
                          className={clsx('r2-common-chip is-compact', item.enough && 'is-owned')}
                          key={item.itemId}
                          title={`${component.name} · 需要 ${item.n} 件，已有 ${item.have} 件`}
                        >
                          <GameImage src={component.pic} alt={component.name} fallback={component.name} />
                          <b>{component.name}</b>
                          <em>
                            {item.have}/{item.n}
                          </em>
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
          <details className="recommend-tip rec-tip-bottom r2-tip">
            <summary>
              <Info size={15} /> 评分与数据说明</summary>
            <p>依据已选英雄、可分配装备和强化符文排序，优先核心英雄与主 C 装备。已标记的同行会降低优先级。阵容进度单独展示，无手牌时参考官方评级。</p>
          </details>
        </div>
      </div>

      {pane === 'in' ? (
        <button
          type="button"
          className="r2-mobile-result-bar"
          onClick={() => switchPane('out', true)}
          aria-label="查看推荐结果"
        >
          <span className="r2-mobile-bar-main">
            <b>{selected?.lineup.name}</b>
          </span>
          <span className="r2-mobile-bar-go">{locked?'查看作战卡':'查看推荐'} <ArrowRight size={14}/></span>
        </button>
      ) : null}

      {showPlanPicker ? (
        <PlanPickerModal
          season={season}
          selectedIds={input.plannedLineupIds}
          onToggle={toggleLocalPlan}
          onLoadMyPlans={loadMyPlans}
          onClose={closePlanPicker}
        />
      ) : null}
    </div>
  );
}
