import Link from 'next/link';
import type { Lineup, SeasonData } from '@/lib/types';
import { splashUrl } from '@/lib/display';
import { keyTraits } from '@/lib/lineup-search';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { LineupCardActions } from './lineup-card-actions';

type CardSeason = Pick<SeasonData, 'slug' | 'name' | 'seasonCode' | 'mode' | 'heroes' | 'traits' | 'items'>;

export function LineupCard({
  season,
  lineup,
  showActions = true,
  showPlan = true,
  className = '',
}: {
  season: CardSeason;
  lineup: Lineup;
  showActions?: boolean;
  showPlan?: boolean;
  className?: string;
}) {
  const carry = season.heroes[lineup.carries[0]] || season.heroes[lineup.board[0]?.hero];
  const traits = keyTraits(lineup, season).slice(0, 6);
  const units = lineup.board
    .slice()
    .sort((a, b) => (season.heroes[a.hero]?.cost || 0) - (season.heroes[b.hero]?.cost || 0));
  const splash = splashUrl(season, carry);

  return (
    <article
      className={`lineup-card ${className}`}
      data-href={`/lineups/${season.slug}/${lineup.id}`}
      tabIndex={0}
    >
      {splash ? (
        <div className="lineup-card-splash" style={{ backgroundImage: `url(${splash})` }} aria-hidden="true" />
      ) : null}
      <div className="lineup-card-body">
        <header className="lineup-card-head">
          <TierBadge tier={lineup.quality} />
          <div className="lineup-card-title">
            <h3>
              <Link href={`/lineups/${season.slug}/${lineup.id}`} className="lineup-card-title-link">
                {lineup.name || lineup.title}
              </Link>
            </h3>
            <div className="lineup-card-pills">
              <span className="lineup-pill">官方攻略</span>
              {lineup.tagName ? <span className="lineup-pill">{lineup.tagName}</span> : null}
            </div>
          </div>
          {showActions ? (
            <LineupCardActions seasonSlug={season.slug} lineupId={lineup.id} title={lineup.name} showPlan={showPlan} />
          ) : null}
        </header>

        <div className="lineup-card-traits">
          {traits.map((row) => (
            <span className={`trait-chip trait-c${row.color}`} key={row.trait.id} data-tip={`trait:${row.trait.id}`}>
              <span className="trait-chip-icon">
                <GameImage src={row.trait.pic} alt={row.trait.name} className="trait-chip-img" fallback={row.trait.name} />
              </span>
              <b>{row.count}</b>
              <span>{row.trait.name}</span>
            </span>
          ))}
        </div>

        <div className="lineup-card-units">
          {units.map((unit, index) => {
            const hero = season.heroes[unit.hero];
            if (!hero) return null;
            const isCarry = lineup.carries.includes(unit.hero);
            return (
              <span
                key={`${unit.hero}-${unit.r}-${unit.c}-${index}`}
                className={`unit-chip cost-edge-${hero.cost} ${isCarry ? 'is-carry' : ''}`}
                data-tip={`hero:${unit.hero}`}
              >
                <span className="unit-chip-face">
                  <GameImage src={hero.pic} alt={hero.name} className="unit-chip-img" fallback={hero.name} />
                </span>
                {isCarry && unit.items.length ? (
                  <span className="unit-chip-items">
                    {unit.items.slice(0, 3).map((itemId) => {
                      const item = season.items[itemId];
                      return item ? (
                        <GameImage
                          key={itemId}
                          src={item.pic}
                          alt={item.name}
                          className="unit-chip-item"
                          fallback={item.name}
                          dataTip={`equip:${itemId}`}
                        />
                      ) : null;
                    })}
                  </span>
                ) : null}
              </span>
            );
          })}
        </div>
      </div>
    </article>
  );
}
