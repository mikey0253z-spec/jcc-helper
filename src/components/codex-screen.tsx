import { CodexExplorer } from './codex-explorer';
import type { SeasonData } from '@/lib/types';
import type { HeroUnlockData } from '@/lib/hero-unlocks';

export type CodexTabKey = 'champions' | 'items' | 'traits' | 'augments';

const TITLES: Record<CodexTabKey, { title: string; description: string }> = {
  champions: { title: '英雄', description: '腾讯官方英雄池、费用、羁绊、属性与技能；需要解锁的英雄单独查看解锁条件。' },
  items: { title: '装备合成', description: '官方基础装备、成型装备与合成公式；横竖两件散件交叉处就是成品。' },
  traits: { title: '羁绊', description: '官方羁绊门槛、效果说明与代表英雄；角标是激活该羁绊的官方阵容数。' },
  augments: { title: '海克斯', description: '官方海克斯效果、等级与图标；角标是官方阵容推荐次数。' },
};

export function CodexScreen({
  season,
  tab,
  focus = '',
  initialQuery,
  initialCost,
  initialItemType,
  initialItemView,
  initialAugmentLevel,
  initialOnlyRecommended,
  initialUnlockOnly,
  heroUnlocks = null,
}: {
  season: SeasonData;
  tab: CodexTabKey;
  focus?: string;
  /** 以下初始筛选都可选：/codex/[tab] 由服务端从 URL 解析传入；/codex 入口未传时由客户端从 URL 恢复。 */
  initialQuery?: string;
  initialCost?: number;
  initialItemType?: string;
  initialItemView?: string;
  initialAugmentLevel?: number;
  initialOnlyRecommended?: boolean;
  initialUnlockOnly?: boolean;
  /** 英雄解锁条件（第三方整理，非官方字段）：仅当前赛季有数据时传入 */
  heroUnlocks?: HeroUnlockData | null;
}) {
  return (
    <div className="codex-page">
      <CodexExplorer
        season={season}
        initialTab={tab}
        initialFocus={focus}
        heading={TITLES[tab]}
        initialQuery={initialQuery}
        initialCost={initialCost}
        initialItemType={initialItemType}
        initialItemView={initialItemView}
        initialAugmentLevel={initialAugmentLevel}
        initialOnlyRecommended={initialOnlyRecommended}
        initialUnlockOnly={initialUnlockOnly}
        heroUnlocks={heroUnlocks}
      />
    </div>
  );
}
