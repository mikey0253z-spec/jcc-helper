import clsx from 'clsx';
import type { SeasonData, Unit } from '@/lib/types';
import { GameImage } from './game-image';

type BoardSeason = Pick<SeasonData, 'heroes' | 'items'>;

export function BoardView({
  season,
  units,
  carries = [],
  compact = false,
  showEdges = true,
}: {
  season: BoardSeason;
  units: Unit[];
  carries?: string[];
  compact?: boolean;
  showEdges?: boolean;
}) {
  const grid = new Map<string, Unit>();
  for (const unit of units) grid.set(`${unit.r},${unit.c}`, unit);
  return (
    <div className={clsx('board-view', compact && 'is-compact')}>
      {showEdges ? <div className="board-edge-label">前排 · 靠近敌人</div> : null}
      <div className="board-grid" role="img" aria-label="官方阵容站位棋盘">
        {[1, 2, 3, 4].map((row) => (
          <div className={clsx('board-row', row % 2 === 0 && 'is-shifted')} key={row}>
            {[1, 2, 3, 4, 5, 6, 7].map((col) => {
              const unit = grid.get(`${row},${col}`);
              if (!unit) return <div className="board-cell is-empty" key={col} />;
              const hero = season.heroes[unit.hero];
              if (!hero) return <div className="board-cell is-empty" key={col} />;
              const isCarry = carries.includes(unit.hero) || Boolean(unit.carry);
              const items = unit.items
                .map((id) => season.items[id])
                .filter(Boolean)
                .slice(0, 3);
              return (
                <div
                  className={clsx('board-cell', 'has-unit', `cost-edge-${hero.cost}`, isCarry && 'is-carry')}
                  key={col}
                  data-tip={`hero:${unit.hero}`}
                >
                  <div className="board-cell-face">
                    <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                  </div>
                  <span className="board-cell-name">{hero.name.replace(/\(.*\)/, '')}</span>
                  {items.length ? (
                    <div className="board-cell-items">
                      {items.map((item) => (
                        <GameImage
                          key={item.id}
                          src={item.pic}
                          alt={item.name}
                          fallback={item.name}
                          className="board-item-icon"
                          dataTip={`equip:${item.id}`}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {showEdges ? <div className="board-edge-label is-back">后排</div> : null}
    </div>
  );
}
