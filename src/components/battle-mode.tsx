'use client';

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  Info,
  LayoutGrid,
  ListChecks,
  Package,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  BATTLE_ASSUMED_NOTE,
  BATTLE_PHASE_TABS,
  type BattleAction,
  type BattleAugmentInfo,
  type BattleCoreHero,
  type BattleHeroInfo,
  type BattleItemInfo,
  type BattleModeData,
  type BattlePhaseKey,
  type BattlePhasePanel,
  type BattleRollPlan,
} from '@/lib/battle-mode';
import { useFocusTrap } from '@/lib/use-focus-trap';
import { GameImage } from './game-image';

function costEdge(cost: number): string {
  return `cost-edge-${Math.min(5, Math.max(1, Number(cost) || 1))}`;
}

function SectionHead({
  icon,
  title,
  meta,
}: {
  icon: ReactNode;
  title: string;
  meta?: ReactNode;
}) {
  return (
    <div className="bm-card-head">
      <span className="bm-card-icon" aria-hidden="true">
        {icon}
      </span>
      <h3 className="bm-card-title">{title}</h3>
      {meta ? <span className="bm-card-meta">{meta}</span> : null}
    </div>
  );
}

/** 紧凑站位棋盘：15 列网格承载交错的两列偏移，复用官方 r/c 坐标。 */
function BattleBoard({ data, panel }: { data: BattleModeData; panel: BattlePhasePanel }) {
  const mainCarryId = data.coreHeroes.find((item) => item.role === 'main')?.heroId || '';
  const carryIds = new Set(
    data.coreHeroes.filter((item) => item.role !== 'equipped').map((item) => item.heroId),
  );
  const grid = new Map<string, BattlePhasePanel['units'][number]>();
  for (const unit of panel.units) grid.set(`${unit.r},${unit.c}`, unit);

  if (!panel.units.length) {
    return <p className="bm-empty">官方未提供该阶段站位</p>;
  }

  const slots: { r: number; c: number; style: CSSProperties }[] = [];
  for (let r = 1; r <= 4; r += 1) {
    for (let c = 1; c <= 7; c += 1) {
      const startCol = r % 2 === 0 ? 2 * c : 2 * c - 1;
      slots.push({ r, c, style: { gridRow: r, gridColumn: `${startCol} / span 2` } });
    }
  }

  return (
    <div className="bm-board-wrap">
      <div className="bm-board-edge">前排 · 靠近敌人</div>
      <div
        className="bm-board"
        role="group"
        aria-label={`${panel.tabLabel}推荐站位，共 ${panel.units.length} 个弈子`}
      >
        {slots.map((slot) => {
          const unit = grid.get(`${slot.r},${slot.c}`);
          const hero = unit ? data.heroes[unit.hero] : undefined;
          if (!unit || !hero) {
            return (
              <div
                key={`${slot.r}-${slot.c}`}
                className="bm-board-slot"
                style={slot.style}
                aria-hidden="true"
              />
            );
          }
          const itemInfos = unit.items
            .flatMap((itemId) => {
              const item = data.items[itemId];
              return item ? [item] : [];
            })
            .slice(0, 3);
          const isMain = unit.hero === mainCarryId;
          const isCarry = isMain || unit.carry || carryIds.has(unit.hero);
          const label = `${hero.name}，${hero.cost} 费${itemInfos.length ? `，装备${itemInfos.map((item) => item.name).join('、')}` : ''}${isMain ? '，主C' : ''}`;
          return (
            <div
              key={`${slot.r}-${slot.c}`}
              className={clsx('bm-board-cell', costEdge(hero.cost), isCarry && 'is-carry', isMain && 'is-main')}
              style={slot.style}
              role="img"
              aria-label={label}
              title={label}
            >
              <GameImage
                src={hero.pic}
                alt={hero.name}
                fallback={hero.name}
                className="bm-unit-img"
                dataTip={`hero:${unit.hero}`}
              />
              {isMain ? <span className="bm-cell-main">主C</span> : null}
              {itemInfos.length ? (
                <span className="bm-cell-items">
                  {itemInfos.map((item) => (
                    <GameImage
                      key={item.id}
                      src={item.pic}
                      alt={item.name}
                      fallback={item.name}
                      className="bm-cell-item-img"
                      dataTip={`equip:${item.id}`}
                    />
                  ))}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="bm-board-edge is-back">后排</div>
    </div>
  );
}

function CoreHeroChip({ core, hero }: { core: BattleCoreHero; hero: BattleHeroInfo }) {
  return (
    <div className={clsx('bm-hero-chip', core.role === 'main' && 'is-main')}>
      <span className={clsx('bm-hero-avatar', costEdge(hero.cost))}>
        <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} dataTip={`hero:${hero.id}`} />
      </span>
      <span className="bm-hero-text">
        <span className="bm-hero-name" title={hero.name}>
          {hero.name}
        </span>
        <span className="bm-hero-meta">{hero.cost} 费</span>
      </span>
      <span className={clsx('bm-tag', `bm-tag-${core.role}`)}>{core.roleLabel}</span>
    </div>
  );
}

function ItemRecipe({
  item,
  items,
}: {
  item: BattleItemInfo;
  items: Record<string, BattleItemInfo>;
}) {
  const components = item.components.flatMap((componentId) => {
    const component = items[componentId];
    return component ? [component] : [];
  });

  if (components.length) {
    return (
      <div className="bm-item-path">
        <span className="bm-path-label">合成</span>
        {components.map((component, index) => (
          <Fragment key={`${component.id}-${index}`}>
            {index > 0 ? (
              <span className="bm-path-plus" aria-hidden="true">
                +
              </span>
            ) : null}
            <span className="bm-piece">
              <GameImage
                src={component.pic}
                alt={component.name}
                fallback={component.name}
                className="bm-piece-img"
                dataTip={`equip:${component.id}`}
              />
              <span className="bm-piece-name">{component.name}</span>
            </span>
          </Fragment>
        ))}
      </div>
    );
  }

  if (item.isBasic) {
    return (
      <div className="bm-item-path">
        <span className="bm-path-label">基础装备</span>
        {item.basic ? <span className="bm-path-note">{item.basic}</span> : null}
      </div>
    );
  }

  if (item.basic) {
    return (
      <div className="bm-item-path">
        <span className="bm-path-label">属性</span>
        <span className="bm-path-note">{item.basic}</span>
      </div>
    );
  }

  return (
    <div className="bm-item-path">
      <span className="bm-path-note">官方未提供合成路径</span>
    </div>
  );
}

function CoreItems({ data }: { data: BattleModeData }) {
  if (!data.coreItems.length) {
    return <p className="bm-empty">官方未提供核心装备</p>;
  }
  return (
    <div className="bm-equip-list">
      {data.coreItems.map((entry) => {
        const item = data.items[entry.itemId];
        const owner = data.heroes[entry.ownerId];
        if (!item || !owner) return null;
        return (
          <article
            className={clsx('bm-item-card', entry.ownerRole === 'main' && 'is-main')}
            key={`${entry.ownerId}:${entry.itemId}`}
          >
            <div className="bm-item-head">
              <GameImage
                src={item.pic}
                alt={item.name}
                fallback={item.name}
                className="bm-item-icon"
                dataTip={`equip:${item.id}`}
              />
              <span className="bm-item-name" title={item.name}>
                {item.name}
              </span>
              <span className="bm-item-owner" title={`${entry.ownerLabel} ${owner.name}`}>
                <span className={clsx('bm-tag', `bm-tag-${entry.ownerRole}`)}>{entry.ownerLabel}</span>
                <span className="bm-item-owner-name">{owner.name}</span>
              </span>
            </div>
            <ItemRecipe item={item} items={data.items} />
          </article>
        );
      })}
    </div>
  );
}

function AugmentList({ augments }: { augments: BattleAugmentInfo[] }) {
  if (!augments.length) {
    return <p className="bm-empty">官方未推荐强化符文</p>;
  }
  return (
    <div className="bm-augment-list">
      {augments.map((augment) => (
        <div
          className={clsx('bm-augment', augment.level > 0 && `bm-augment-l${augment.level}`)}
          key={augment.id}
        >
          <GameImage
            src={augment.icon}
            alt={augment.name}
            fallback={augment.name}
            className="bm-augment-icon"
            dataTip={`hex:${augment.id}`}
          />
          <span className="bm-augment-text">
            <span className="bm-augment-name" title={augment.name}>
              {augment.name}
            </span>
            {augment.quality ? (
              <span className="bm-augment-quality">{augment.quality}</span>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}

function RhythmBlock({ rhythm }: { rhythm: BattlePhasePanel['rhythm'] }) {
  return (
    <div className="bm-rhythm">
      {rhythm.text ? (
        <p className="bm-rhythm-text">{rhythm.text}</p>
      ) : (
        <p className="bm-empty">官方未提供升级节奏</p>
      )}
      <div className="bm-route">
        <div className="bm-route-head">
          <span className="bm-route-kicker">阶段路线</span>
          <span className="bm-route-label">{rhythm.routeLabel}</span>
          {rhythm.assumed ? <span className="bm-tag bm-tag-assumed">常规节奏</span> : null}
        </div>
        {rhythm.routeGoal ? (
          <p className="bm-route-goal">{rhythm.routeGoal}</p>
        ) : (
          <p className="bm-route-goal is-empty">官方未提供阶段目标</p>
        )}
      </div>
    </div>
  );
}

function RollBlock({ roll }: { roll: BattleRollPlan }) {
  return (
    <div className="bm-roll">
      {roll.assumed ? (
        <p className="bm-assumed" role="note">
          <Info size={14} aria-hidden="true" />
          <span>{roll.note || BATTLE_ASSUMED_NOTE}</span>
        </p>
      ) : null}
      {roll.events.length ? (
        <ol className="bm-timeline" aria-label="升搜节点时间线">
          {roll.events.map((event, index) => (
            <li
              className="bm-timeline-item"
              key={`${event.round}-${event.alt}-${event.level}-${index}`}
            >
              <span className="bm-timeline-dot" aria-hidden="true" />
              <span className="bm-roll-round">
                {event.round}
                {event.alt ? ` / ${event.alt}` : ''}
              </span>
              <span className="bm-roll-level">
                {event.level > 0 ? `上 ${event.level} 级` : '等级未写明'}
              </span>
              <span className={clsx('bm-roll-flag', event.roll && 'is-roll')}>
                {event.roll ? 'D 牌' : '不 D / 存钱'}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="bm-empty">官方未提供搜牌节点</p>
      )}
      {roll.rawGuide ? (
        <div className="bm-roll-raw">
          <span className="bm-raw-label">官方 dTime 原文</span>
          <p>“{roll.rawGuide}”</p>
        </div>
      ) : null}
    </div>
  );
}

function ActionBlock({ action }: { action: BattleAction }) {
  return (
    <div className="bm-action" data-tone={action.tone}>
      {action.text ? (
        <p className="bm-action-text">{action.text}</p>
      ) : (
        <p className="bm-empty">官方未提供阶段建议</p>
      )}
      {action.hint ? <p className="bm-action-hint">{action.hint}</p> : null}
    </div>
  );
}

export function BattleMode({ data }: { data: BattleModeData }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<BattlePhaseKey>('early');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const wasOpenRef = useRef(false);
  const idPrefix = useId();

  useFocusTrap(open, dialogRef);

  const panels = data.panels;
  const activePanel = panels.find((panel) => panel.key === phase) || panels[0];
  const selectedKey = activePanel?.key || 'early';

  // 打开时锁 body 滚动（保存原值，关闭/卸载时原样还原），并接管 Esc。
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // 打开聚焦关闭按钮，关闭后把焦点还给触发按钮。
  useEffect(() => {
    if (open) {
      closeRef.current?.focus();
      wasOpenRef.current = true;
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  function openDialog() {
    setPhase('early');
    setOpen(true);
  }

  function closeDialog() {
    setOpen(false);
  }

  function selectPhase(key: BattlePhaseKey) {
    setPhase(key);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const last = BATTLE_PHASE_TABS.length - 1;
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = index >= last ? 0 : index + 1;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = index <= 0 ? last : index - 1;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = last;
    } else {
      return;
    }
    event.preventDefault();
    selectPhase(BATTLE_PHASE_TABS[next].key);
    tabRefs.current[next]?.focus();
  }

  const mainItemCount = data.coreItems.filter((entry) => entry.ownerRole === 'main').length;
  const itemMeta = data.coreItems.length
    ? mainItemCount
      ? `主C ${mainItemCount} 件 · 共 ${data.coreItems.length} 件`
      : `共 ${data.coreItems.length} 件`
    : undefined;
  const subtitle = [
    data.lineup.name || data.lineup.title,
    data.season.seasonCode || data.season.name,
    data.lineup.version ? `游戏版本 v${data.lineup.version}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-sm bm-trigger"
        onClick={openDialog}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Swords size={15} aria-hidden="true" />
        <span>对局模式</span>
      </button>

      {open
        ? createPortal(
            <div
              className="bm-overlay"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) closeDialog();
              }}
            >
              <div
                ref={dialogRef}
                className="bm-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="对局模式"
                tabIndex={-1}
              >
                <header className="bm-dialog-head">
                  <div className="bm-dialog-title">
                    <span className="bm-dialog-mark" aria-hidden="true">
                      <Swords size={17} />
                    </span>
                    <div className="bm-dialog-title-text">
                      <h2>对局模式</h2>
                      {subtitle ? <p className="bm-dialog-sub">{subtitle}</p> : null}
                    </div>
                  </div>
                  <button
                    ref={closeRef}
                    type="button"
                    className="bm-close"
                    onClick={closeDialog}
                    aria-label="关闭对局模式"
                    title="关闭（Esc）"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </header>

                <div className="bm-tabbar">
                  <div className="bm-tabs" role="tablist" aria-label="对局阶段">
                    {BATTLE_PHASE_TABS.map((tab, index) => {
                      const selected = selectedKey === tab.key;
                      return (
                        <button
                          key={tab.key}
                          ref={(node) => {
                            tabRefs.current[index] = node;
                          }}
                          id={`${idPrefix}-tab-${tab.key}`}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          aria-controls={`${idPrefix}-panel`}
                          tabIndex={selected ? 0 : -1}
                          className={clsx('bm-tab', selected && 'is-on')}
                          onClick={() => selectPhase(tab.key)}
                          onKeyDown={(event) => onTabKeyDown(event, index)}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                  {activePanel ? <span className="bm-tab-meta">{activePanel.stageLabel}</span> : null}
                </div>

                <div ref={bodyRef} className="bm-body">
                  {activePanel ? (
                    <div
                      role="tabpanel"
                      id={`${idPrefix}-panel`}
                      aria-labelledby={`${idPrefix}-tab-${activePanel.key}`}
                      className="bm-layout"
                    >
                      <div className="bm-col bm-col-left">
                        <section className="bm-card bm-card-board" aria-label="推荐站位">
                          <SectionHead
                            icon={<LayoutGrid size={15} />}
                            title="推荐站位"
                            meta={activePanel.stageLabel}
                          />
                          <BattleBoard data={data} panel={activePanel} />
                          {activePanel.units.length ? (
                            <p
                              className={clsx(
                                'bm-board-note',
                                activePanel.boardFallback && 'is-fallback',
                              )}
                            >
                              {activePanel.boardLabel}
                            </p>
                          ) : null}
                        </section>

                        <section className="bm-card bm-card-equip" aria-label="核心装备">
                          <SectionHead
                            icon={<Package size={15} />}
                            title="核心装备"
                            meta={itemMeta}
                          />
                          <CoreItems data={data} />
                        </section>
                      </div>

                      <div className="bm-col bm-col-right">
                        <section className="bm-card bm-card-heroes" aria-label="核心英雄">
                          <SectionHead
                            icon={<Users size={15} />}
                            title="核心英雄"
                            meta={data.coreHeroes.length ? `${data.coreHeroes.length} 名` : undefined}
                          />
                          {data.coreHeroes.length ? (
                            <div className="bm-hero-list">
                              {data.coreHeroes.map((core) => {
                                const hero = data.heroes[core.heroId];
                                return hero ? (
                                  <CoreHeroChip key={core.heroId} core={core} hero={hero} />
                                ) : null;
                              })}
                            </div>
                          ) : (
                            <p className="bm-empty">官方未提供核心英雄</p>
                          )}
                        </section>

                        <section className="bm-card bm-card-runes" aria-label="强化符文推荐">
                          <SectionHead
                            icon={<Sparkles size={15} />}
                            title="强化符文"
                            meta={data.augments.length ? `官方推荐 ${data.augments.length} 个` : undefined}
                          />
                          <AugmentList augments={data.augments} />
                        </section>

                        <section className="bm-card bm-card-rhythm" aria-label="升级节奏">
                          <SectionHead icon={<TrendingUp size={15} />} title="升级节奏" />
                          <RhythmBlock rhythm={activePanel.rhythm} />
                        </section>

                        <section className="bm-card bm-card-roll" aria-label="搜牌节点">
                          <SectionHead
                            icon={<ListChecks size={15} />}
                            title="搜牌节点"
                            meta={
                              activePanel.roll.assumed
                                ? '常规节奏提示'
                                : activePanel.roll.styleLabel || undefined
                            }
                          />
                          <RollBlock roll={activePanel.roll} />
                        </section>

                        <section className="bm-card bm-card-action" aria-label="当前阶段操作建议">
                          <SectionHead
                            icon={<Target size={15} />}
                            title="当前阶段建议"
                            meta={activePanel.action.where || undefined}
                          />
                          <ActionBlock action={activePanel.action} />
                        </section>
                      </div>
                    </div>
                  ) : (
                    <p className="bm-empty">官方未提供该阵容的阶段数据</p>
                  )}

                  <p className="bm-footnote">
                    站位、装备、强化符文与节奏原文来自官方阵容数据；升搜解析与阶段建议由本站推荐算法按所选阶段计算。
                  </p>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
