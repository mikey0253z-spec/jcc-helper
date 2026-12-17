'use client';

import { splashUrl } from '@/lib/display';
import { useState } from 'react';
import Link from 'next/link';
import { Check, Star, Flag, ChevronRight, RefreshCw } from 'lucide-react';
import type { RecInput, RecSeason, RecommendationAnalysis as Rec } from '@/lib/recommend';
import { hasHandInput } from '@/lib/recommend';
import { useUserData } from './providers';
import { GameImage } from './game-image';
import { BoardView } from './board-view';
import { CompareButton } from './compare-button';
import { TierBadge } from './tier-badge';

type Props = {
  season: RecSeason & {slug:string;mode:string;seasonCode:string};
  selected:Rec; ranked:Rec[]; alternatives:Rec[]; input:RecInput; locked:boolean;
  onHero:(id:string)=>void; onPlan:(id:string)=>void;
  onPreview:(id:string|null)=>void; onLock:(id?:string)=>void;
};

function reason(r:Rec, season:RecSeason, input:RecInput) {
  if (r.augmentGate && r.augmentGate.gate !== 'have') return r.reasons.find(x=>x.kind==='stage')?.text;
  const heroes = r.lineup.board.filter(u=>input.heroes.includes(u.hero)).map(u=>season.heroes[u.hero]?.name);
  const hit = r.items.ready[0] || r.items.craft[0] || r.items.partial[0];
  const signals = [
    heroes.length ? '已有'+heroes.slice(0,3).join('、') : '',
    hit ? (hit.status==='ready'?'可用':hit.status==='craft'?'可直接合成':'散件可用于')+season.items[hit.itemId].name : '',
    r.reasons.find(x=>x.kind==='augment')?.text,
    r.competition.penalty ? '有同行争抢' : ''
  ].filter(Boolean);
  return signals.join('，') || (hasHandInput(input)?'暂无直接命中，可继续补充手牌':'按官方评级排序');
}

export function FocusPanel({season,selected,locked,ranked,alternatives,input,onHero,onPlan,onPreview,onLock}:Props){
  const {isFav,toggleFav}=useUserData();
  const [board,setBoard]=useState(false);
  const {lineup:l,battle,items}=selected;
  const main=l.carries[0] || l.board[0]?.hero;
  const carry=season.heroes[main];
  const core=items.rows.filter(row=>row.heroId===main).slice(0,3);
  const next=core.find(row=>row.status==='craft') || core.find(row=>row.status!=='ready');
  const missing=next?.lack.map(id=>season.items[id]?.name).filter(Boolean).join(' + ');
  const picks=[...battle.buy.must,...battle.buy.can,...battle.buy.transition]
    .filter(chip=>!chip.owned && chip.reachable && !input.heroes.includes(chip.heroId));
  const buys=Array.from(new Set(picks.map(p=>p.heroId))).slice(0,3);
  const action=selected.augmentGate && selected.augmentGate.gate!=='have' ? reason(selected,season,input)
    : input.stage && battle.tone==='urgent' ? battle.action
    : next ? (next.status==='craft'?'可合成':'优先补')+season.items[next.itemId].name
    : input.stage ? battle.action : '补充阶段信息，查看运营节奏';
  const href='/lineups/'+season.slug+'/'+l.id;
  const fav=isFav(season.slug,l.id);
  const planned=input.plannedLineupIds.includes(l.id);
  const other=ranked.filter(a=>a!==selected && !alternatives.includes(a));
  const icon=(data:{name:string;pic:string},owned=false)=>(
    <span className="yc-pic"><GameImage src={data.pic} alt={data.name} fallback={data.name}/>
    {owned && <Check size={16}/>}</span>);
  const secondary=(r:Rec)=>{
    const a=r.lineup;
    const c=a.carries[0]||a.board[0]?.hero;
    return <div className="yc-option" key={a.id}>
      <button className="yc-row" onClick={()=>onPreview(a.id)}>
        {season.heroes[c] && icon(season.heroes[c])}
        <span className="yc-desc"><strong>{a.name||a.title} <TierBadge tier={a.quality}/></strong>
        <small>{reason(r,season,input)}</small></span>
        <span className="yc-items">{r.items.rows.filter(i=>i.heroId===c).slice(0,3).map((i,k)=><span key={k}>{icon(season.items[i.itemId],i.status==='ready')}</span>)}</span>
        <ChevronRight size={17}/></button>
      <CompareButton seasonSlug={season.slug} lineupId={a.id} title={a.title}/>
    </div>
  };

  return <>
    <section className="panel yc-focus">
      <div className="yc-head yc-focus-head">
        <h2>{locked?'本局作战卡':!hasHandInput(input)?'官方精选':selected===ranked[0]?'推荐阵容':'备选预览'}</h2>
        {locked ? <button type="button" className="link-btn" onClick={()=>{setBoard(false);onLock()}}><RefreshCw size={15}/>重新选择阵容</button>
          : selected!==ranked[0]? <button type="button" className="link-btn" onClick={()=>onPreview(null)}>回到首选</button>
          : <small>{input.mode==='plan'?'只看预定':'全部阵容'} · {ranked.length} 套</small>}
      </div>
      <div className="yc-art" style={{backgroundImage:carry?.paint?'url("'+splashUrl(season,carry)+'")':undefined}}>
        <div><TierBadge tier={l.quality}/> 官方攻略　{l.tagName}</div>
        <h2>{l.name||l.title}</h2>
        <span>{l.sub||l.title.split('】')[1]}</span>
      </div>
      <div className="yc-content">
        <div className="yc-reason" aria-live="polite">
          <b>{locked?'下一步':hasHandInput(input)?'推荐理由':'官方精选'}</b>
          <span>{locked?action:reason(selected,season,input)}
          {locked && next && !selected.augmentGate && !(input.stage && battle.tone==='urgent') && missing && '，还需'+missing}
          {locked && selected.competition.penalty>0 && ' · 注意同行争抢'}</span>
        </div>
        {locked && <div className="yc-loadout">
          <strong>{carry?.name}出装</strong>
          {core.map((row,j)=><div key={j}>{icon(season.items[row.itemId],row.status==='ready')}
            <span>{season.items[row.itemId].name}<small>{row.status==='ready'?'已拥有':row.status==='craft'?'可直接合成':row.lack.map(id=>season.items[id]?.name).join(' + ')||'待获取'}</small></span>
          </div>)}
        </div>}
        <div className="yc-head"><strong>阵容组成</strong><small>已选中 {selected.heroStats.owned} / {selected.heroStats.total}</small></div>
        <div className="yc-team">{l.board.map(({hero},j)=>{
          const h=season.heroes[hero];
          const owned=input.heroes.includes(hero);
          return h && <button key={j} type="button" data-tip={`hero:${h.id}`} aria-pressed={owned} onClick={()=>onHero(hero)}>
            {icon(h,owned)}<small>{h.name}</small></button>
        })}</div>
        <div className="yc-actions">
          {locked?<><b>拿牌建议</b>{buys.length?buys.map(id=><span key={id}>{season.heroes[id]?.name}</span>):<small>{input.stage?'暂无优先目标':'补充阶段或等级'}</small>}</>
            :<><small>主 C 装备</small>{core.map((row,k)=><span key={k} title={season.items[row.itemId].name}>{icon(season.items[row.itemId],row.status==='ready')}</span>)}</>}
          <div className="yc-tools">
            {locked?<button className="btn btn-sm" onClick={()=>setBoard(!board)}>{board?'收起':'查看'}站位</button>:<>
            <button className="icon-action" title={planned?'取消本局预定':'预定本局'} aria-pressed={planned} onClick={()=>onPlan(l.id)}><Flag size={17} fill={planned?'currentColor':'none'}/></button>
            <CompareButton seasonSlug={season.slug} lineupId={l.id} title={l.title}/>
            <button className="icon-action" title={fav?'取消收藏':'收藏'} onClick={()=>toggleFav(season.slug,l.id,'收藏')}><Star size={18} fill={fav?'currentColor':'none'}/></button></>}
            <Link href={href} className={locked?'btn btn-primary':'btn'}>{locked?'完整攻略':'查看攻略'}</Link>
            {!locked && <button className="btn btn-primary" onClick={()=>onLock(l.id)}>本局就玩</button>}
          </div>
        </div>
        {locked && board && <BoardView season={season} units={l.board} carries={l.carries} compact/>}
      </div>
    </section>
    {!locked && alternatives.length>0 && <>
      <div className="yc-head"><h3>备选阵容</h3><span> </span></div>
      <div className="panel yc-choices">{alternatives.map(secondary)}</div>
      {!!other.length && <details className="yc-more"><summary>其余 {other.length} 套阵容</summary>{other.map(secondary)}</details>}
    </>}
  </>
}
