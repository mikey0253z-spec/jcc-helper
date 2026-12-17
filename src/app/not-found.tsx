import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="not-found-page">
      <span className="not-found-icon"><Compass size={28} /></span>
      <p className="eyebrow">404 · OFF THE BOARD</p>
      <h1>这个位置没有弈子</h1>
      <p>你访问的页面不存在，或者对应赛季的官方数据已经调整。可以回到首页，或到官方阵容库重新开始。</p>
      <div className="not-found-actions">
        <Link href="/" className="btn btn-primary"><ArrowLeft size={15} /> 回到首页</Link>
        <Link href="/lineups" className="btn">去官方阵容库</Link>
      </div>
    </div>
  );
}
