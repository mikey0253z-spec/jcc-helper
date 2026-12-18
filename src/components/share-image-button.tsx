'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Download, ImageDown, X } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useToast } from './providers';
import { useFocusTrap } from '@/lib/use-focus-trap';

export interface ShareImagePayload {
  seasonCode: string;
  seasonName: string;
  lineup: {
    name: string;
    title: string;
    quality: string;
    tagName: string;
    authorName: string;
    version: string;
    shareCode: string;
    guide: { dTime: string; early: string; position: string; equip: string };
  };
  board: {
    name: string;
    pic: string;
    cost: number;
    r: number;
    c: number;
    carry: boolean;
    items: { name: string; pic: string }[];
  }[];
  traits: { name: string; pic: string; color: number; count: number }[];
  coreItems: { name: string; pic: string }[];
  hexRec: { name: string; icon: string; level: number }[];
  hexAlt: { name: string; icon: string; level: number }[];
}

const W = 1080;
const H = 2200;
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const MONO = '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';

const COST_COLOR: Record<number, string> = {
  1: '#9aa69f',
  2: '#4fb38f',
  3: '#5596dc',
  4: '#9d7be4',
  5: '#e0ad49',
};

const TIER_BG: Record<string, [string, string, string]> = {
  S: ['#f0bc48', '#d77a2b', '#2e1900'],
  A: ['#8972ed', '#6552c9', '#ffffff'],
  B: ['#4788da', '#3064ae', '#ffffff'],
  C: ['#7c8a92', '#606d75', '#ffffff'],
  D: ['#9f5c58', '#7f4541', '#ffffff'],
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(x + w, y + h * 0.25);
  ctx.lineTo(x + w, y + h * 0.75);
  ctx.lineTo(cx, y + h);
  ctx.lineTo(x, y + h * 0.75);
  ctx.lineTo(x, y + h * 0.25);
  ctx.closePath();
}

function drawQrCode(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 4;
  const total = count + quiet * 2;
  const cell = Math.max(2, Math.floor(size / total));
  const drawn = cell * total;
  const offsetX = x + Math.floor((size - drawn) / 2);
  const offsetY = y + Math.floor((size - drawn) / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#06130f';
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue;
      ctx.fillRect(
        offsetX + (col + quiet) * cell,
        offsetY + (row + quiet) * cell,
        cell,
        cell,
      );
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let done = false;
    const finish = (value: HTMLImageElement | null) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 9000);
    img.onload = () => {
      window.clearTimeout(timer);
      finish(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    img.src = `${src}${src.includes('?') ? '&' : '?'}share=1`;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fallbackLabel: string,
  fallbackColor = '#1e3b31',
) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (img) {
    const scale = Math.max(w / img.width, h / img.height);
    const sw = w / scale;
    const sh = h / scale;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.78)';
    ctx.font = `700 ${Math.round(Math.min(w, h) * 0.34)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((fallbackLabel || '?').slice(0, 1), x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  const paragraphs = String(text || '').split('\n');
  for (const paragraph of paragraphs) {
    let current = '';
    for (const ch of paragraph) {
      if (ctx.measureText(current + ch).width > maxWidth && current) {
        lines.push(current);
        current = ch;
      } else {
        current += ch;
      }
    }
    if (current) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  const sliced = lines.slice(0, maxLines);
  const total = lines.length;
  if (total > maxLines && sliced.length) {
    let last = sliced[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    sliced[maxLines - 1] = `${last}…`;
  }
  return sliced;
}

function drawWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  return y + lines.length * lineHeight;
}

type SharePreview = { url: string; blob: Blob; fileName: string };

export function ShareImageButton({ payload }: { payload: ShareImagePayload }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<SharePreview | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  useFocusTrap(Boolean(preview), previewRef);

  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreview(null);
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [preview]);

  useEffect(() => () => {
    // 延迟释放：保存动作点击后，浏览器仍有机会开始下载
    if (!preview) return;
    const url = preview.url;
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, [preview]);

  async function generate() {
    if (busy) return;
    setBusy(true);
    try {
      if (document.readyState !== 'complete') {
        await new Promise<void>((resolve) => window.addEventListener('load', () => resolve(), { once: true }));
      }
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
      });

      const imageSources = [
        ...payload.board.map((unit) => unit.pic),
        ...payload.board.flatMap((unit) => unit.items.map((item) => item.pic)),
        ...payload.traits.map((trait) => trait.pic),
        ...payload.coreItems.map((item) => item.pic),
        ...payload.hexRec.map((augment) => augment.icon),
        ...payload.hexAlt.map((augment) => augment.icon),
      ].filter(Boolean);
      const uniqueSources = [...new Set(imageSources)];
      const loaded = await Promise.all(uniqueSources.map((src) => loadImage(src)));
      const images = new Map<string, HTMLImageElement | null>();
      uniqueSources.forEach((src, index) => images.set(src, loaded[index]));
      const brandLogo = await loadImage('/brand/chanyiju-dark.svg');

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('当前浏览器不支持 Canvas');
      const detailUrl = window.location.href.split('#')[0];

      // 背景
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0b1c17');
      bg.addColorStop(0.55, '#102a22');
      bg.addColorStop(1, '#081611');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W - 80, 40, 20, W - 80, 40, 560);
      glow.addColorStop(0, 'rgba(200, 150, 45, 0.28)');
      glow.addColorStop(1, 'rgba(200, 150, 45, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 760);
      ctx.strokeStyle = 'rgba(255,255,255,.035)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 54) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y <= H; y += 54) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // 顶部品牌
      ctx.save();
      if (brandLogo) {
        ctx.drawImage(brandLogo, 64, 42, 256, 72);
      } else {
        ctx.fillStyle = '#f5f0e4';
        ctx.font = `800 40px ${FONT}`;
        ctx.fillText('铲奕局', 64, 100);
      }
      ctx.fillStyle = 'rgba(245,240,228,.5)';
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText('铲奕局 · 官方阵容分享', 64, 140);
      ctx.restore();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e4bd63';
      ctx.font = `700 22px ${FONT}`;
      ctx.fillText(`${payload.seasonCode} · 腾讯官方数据`, W - 64, 96);
      ctx.fillStyle = 'rgba(245,240,228,.42)';
      ctx.font = `500 18px ${MONO}`;
      ctx.fillText(`v${payload.lineup.version || '-'}`, W - 64, 124);
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(255,255,255,.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 154);
      ctx.lineTo(W - 64, 154);
      ctx.stroke();

      // 标题区
      const tier = TIER_BG[String(payload.lineup.quality || 'C')] || TIER_BG.C;
      const tierGradient = ctx.createLinearGradient(64, 190, 142, 268);
      tierGradient.addColorStop(0, tier[0]);
      tierGradient.addColorStop(1, tier[1]);
      roundRect(ctx, 64, 190, 80, 80, 19);
      ctx.fillStyle = tierGradient;
      ctx.fill();
      ctx.fillStyle = tier[2];
      ctx.font = `800 46px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(payload.lineup.quality || 'C'), 104, 245);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#f9f5ea';
      ctx.font = `800 52px ${FONT}`;
      const titleLines = wrapLines(ctx, payload.lineup.title || payload.lineup.name, W - 64 - 168, 2);
      let titleY = 236;
      titleLines.forEach((line) => {
        ctx.fillText(line, 168, titleY);
        titleY += 62;
      });
      const metaY = Math.max(188 + 80 + 34, titleY - 8);
      ctx.fillStyle = 'rgba(245,240,228,.6)';
      ctx.font = `500 23px ${FONT}`;
      const meta = [payload.lineup.authorName || '官方阵容', payload.lineup.tagName, `${payload.seasonCode} ${payload.seasonName}`]
        .filter(Boolean)
        .join('  ·  ');
      ctx.fillText(meta, 168, Math.min(metaY, 340));

      // 棋盘：官方六边形样式（交错行、费用色外框、深色内底）
      const gap = 12;
      const boardWidth = W - 128;
      const shift = gap / 2;
      const cw = (boardWidth - gap * 6 - shift) / 7.5;
      const ch = cw * 1.1547;
      const rowStep = ch * 0.75 + gap + 2;
      const boardHeight = ch + rowStep * 3;
      const boardTop = 440;
      const totalWidth = cw * 7 + gap * 6 + (cw / 2 + gap / 2);
      const boardX = (W - totalWidth) / 2;
      const occupied = new Map<string, ShareImagePayload['board'][number]>();
      payload.board.forEach((unit) => occupied.set(`${unit.r},${unit.c}`, unit));
      ctx.fillStyle = 'rgba(255,255,255,.04)';
      roundRect(ctx, 46, boardTop - 28, W - 92, boardHeight + 58, 28);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.08)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(245,240,228,.48)';
      ctx.font = `500 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('前排 · 靠近敌人', W / 2, boardTop - 8);

      for (let r = 1; r <= 4; r += 1) {
        const rowX = boardX + (r % 2 === 0 ? cw / 2 + gap / 2 : 0);
        for (let c = 1; c <= 7; c += 1) {
          const cx = rowX + (c - 1) * (cw + gap) + cw / 2;
          const cy = boardTop + (r - 1) * rowStep + ch / 2;
          const unit = occupied.get(`${r},${c}`);

          ctx.save();
          hexPath(ctx, cx, cy, cw, ch);
          if (unit) {
            ctx.fillStyle = COST_COLOR[unit.cost] || '#8b9a92';
            if (unit.carry) {
              ctx.shadowColor = 'rgba(245,181,68,.7)';
              ctx.shadowBlur = 26;
            }
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(255,255,255,.035)';
            ctx.fill();
          }
          ctx.restore();

          if (!unit) {
            ctx.save();
            hexPath(ctx, cx, cy, cw - 4, ch - 4);
            ctx.strokeStyle = 'rgba(255,255,255,.085)';
            ctx.lineWidth = 2;
            ctx.setLineDash([7, 7]);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          const innerW = cw - 10;
          const innerH = ch - 10;
          ctx.save();
          hexPath(ctx, cx, cy, innerW, innerH);
          ctx.clip();
          ctx.fillStyle = '#1a1d24';
          ctx.fillRect(cx - innerW / 2, cy - innerH / 2, innerW, innerH);
          const heroImg = images.get(unit.pic) || null;
          if (heroImg) {
            const scale = Math.max(innerW / heroImg.width, innerH / heroImg.height);
            const sw = innerW / scale;
            const sh = innerH / scale;
            ctx.drawImage(
              heroImg,
              (heroImg.width - sw) / 2,
              (heroImg.height - sh) / 2,
              sw,
              sh,
              cx - innerW / 2,
              cy - innerH / 2,
              innerW,
              innerH,
            );
          } else {
            ctx.fillStyle = '#26483b';
            ctx.fillRect(cx - innerW / 2, cy - innerH / 2, innerW, innerH);
          }
          ctx.restore();

          // 英雄名与装备角标沿用官网棋盘布局。
          const hasItems = unit.items.length > 0;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `600 18px ${FONT}`;
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(0,0,0,.72)';
          const name = unit.name.replace(/\(.*\)/, '').slice(0, 6);
          const nameY = cy + ch * (hasItems ? 0.15 : 0.27);
          ctx.strokeText(name, cx, nameY);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(name, cx, nameY);
          ctx.restore();

          const cellItems = unit.items.slice(0, 3);
          if (cellItems.length) {
            const itemSize = 30;
            const itemGap = 2;
            const rowWidth = cellItems.length * itemSize + (cellItems.length - 1) * itemGap;
            const startX = cx - rowWidth / 2;
            const itemY = cy + ch / 2 - itemSize + 7;
            cellItems.forEach((item, index) => {
              const itemX = startX + index * (itemSize + itemGap);
              ctx.fillStyle = '#07130f';
              roundRect(ctx, itemX - 2, itemY - 2, itemSize + 4, itemSize + 4, 7);
              ctx.fill();
              drawCover(ctx, images.get(item.pic) || null, itemX, itemY, itemSize, itemSize, 6, item.name, '#213d33');
            });
          }
        }
      }

      const boardBottom = boardTop + boardHeight;
      ctx.fillStyle = 'rgba(245,240,228,.48)';
      ctx.font = `500 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('后排', W / 2, boardBottom + 26);
      ctx.textAlign = 'left';

      // 羁绊
      let cursorY = boardBottom + 68;
      ctx.fillStyle = '#e4bd63';
      ctx.font = `700 23px ${FONT}`;
      ctx.fillText('成型羁绊', 64, cursorY);
      cursorY += 18;
      let chipX = 64;
      ctx.font = `600 24px ${FONT}`;
      payload.traits.slice(0, 6).forEach((trait) => {
        const label = `${trait.count} ${trait.name}`;
        const chipWidth = 56 + ctx.measureText(label).width + 22;
        if (chipX + chipWidth > W - 64) {
          chipX = 64;
          cursorY += 52;
        }
        roundRect(ctx, chipX, cursorY, chipWidth, 42, 21);
        ctx.fillStyle = 'rgba(255,255,255,.09)';
        ctx.fill();
        drawCover(ctx, images.get(trait.pic) || null, chipX + 8, cursorY + 7, 28, 28, 14, trait.name, '#25473b');
        ctx.fillStyle = '#f7f1e3';
        ctx.font = `600 24px ${FONT}`;
        ctx.fillText(label, chipX + 44, cursorY + 30);
        chipX += chipWidth + 10;
      });
      cursorY += 42 + 28;

      if (payload.coreItems.length) {
        ctx.fillStyle = '#e4bd63';
        ctx.font = `700 23px ${FONT}`;
        ctx.fillText('核心装备', 64, cursorY);
        let itemX = 64;
        let itemY = cursorY + 16;
        payload.coreItems.slice(0, 5).forEach((item) => {
          ctx.font = `500 23px ${FONT}`;
          const textWidth = ctx.measureText(item.name).width;
          const chipWidth = 48 + textWidth + 22;
          if (itemX + chipWidth > W - 64) {
            itemX = 64;
            itemY += 58;
          }
          roundRect(ctx, itemX, itemY, chipWidth, 46, 12);
          ctx.fillStyle = 'rgba(255,255,255,.07)';
          ctx.fill();
          drawCover(ctx, images.get(item.pic) || null, itemX + 5, itemY + 5, 36, 36, 9, item.name, '#213d33');
          ctx.fillStyle = '#e8e3d6';
          ctx.font = `500 23px ${FONT}`;
          ctx.fillText(item.name, itemX + 49, itemY + 31);
          itemX += chipWidth + 10;
        });
        cursorY = itemY + 46 + 30;
      }

      const augmentTier: Record<number, string> = { 1: '白银', 2: '黄金', 3: '棱彩' };
      const drawAugmentSection = (
        title: string,
        items: { name: string; icon: string; level: number }[],
        startY: number,
      ) => {
        if (!items.length) return startY;
        let y = startY;
        ctx.fillStyle = '#e4bd63';
        ctx.font = `700 23px ${FONT}`;
        ctx.fillText(title, 64, y);
        y += 16;
        let x = 64;
        items.forEach((item) => {
          ctx.font = `600 22px ${FONT}`;
          const label = `${item.name} · ${augmentTier[item.level] || '海克斯'}`;
          const chipWidth = 50 + ctx.measureText(label).width + 20;
          if (x + chipWidth > W - 64) {
            x = 64;
            y += 54;
          }
          roundRect(ctx, x, y, chipWidth, 46, 12);
          ctx.fillStyle = 'rgba(255,255,255,.07)';
          ctx.fill();
          drawCover(ctx, images.get(item.icon) || null, x + 6, y + 6, 34, 34, 8, item.name, '#213d33');
          ctx.fillStyle = '#f2ecde';
          ctx.font = `600 22px ${FONT}`;
          ctx.fillText(label, x + 46, y + 31);
          x += chipWidth + 10;
        });
        return y + 46 + 26;
      };
      cursorY = drawAugmentSection('推荐海克斯', payload.hexRec, cursorY);
      cursorY = drawAugmentSection('备选海克斯', payload.hexAlt, cursorY);

      // 官方攻略摘录
      const guideSections = [
        { title: 'D 牌节奏', text: payload.lineup.guide.dTime },
        { title: '前期过渡', text: payload.lineup.guide.early },
      ].filter((section) => section.text);
      const guideTop = Math.max(cursorY + 12, 1320);
      ctx.strokeStyle = 'rgba(255,255,255,.1)';
      ctx.beginPath();
      ctx.moveTo(64, guideTop - 20);
      ctx.lineTo(W - 64, guideTop - 20);
      ctx.stroke();
      let gy = guideTop + 18;
      for (const section of guideSections.slice(0, 2)) {
        ctx.fillStyle = '#e4bd63';
        ctx.font = `700 26px ${FONT}`;
        ctx.fillText(section.title, 64, gy);
        gy += 22;
        ctx.fillStyle = 'rgba(245,240,228,.82)';
        ctx.font = `400 27px ${FONT}`;
        gy = drawWrapped(ctx, section.text, 64, gy + 22, W - 128, 42, 3) + 24;
        if (gy > 1840) break;
      }

      // 底部：阵容码、分享二维码与来源
      const footerTop = H - 300;
      const qrCardSize = 152;
      const qrSize = 128;
      const qrX = W - 64 - qrCardSize;
      const qrY = footerTop + 2;
      const codeCardWidth = W - 64 * 2 - qrCardSize - 24;
      if (payload.lineup.shareCode) {
        roundRect(ctx, 64, footerTop, codeCardWidth, 116, 18);
        ctx.fillStyle = 'rgba(228,189,99,.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(228,189,99,.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#e4bd63';
        ctx.font = `700 21px ${FONT}`;
        ctx.fillText('掌盟阵容码', 88, footerTop + 38);
        ctx.fillStyle = '#f5f0e4';
        ctx.font = `600 23px ${MONO}`;
        const code = payload.lineup.shareCode;
        while (ctx.measureText(code).width > codeCardWidth - 48 && Number(ctx.font.match(/(\d+)px/)?.[1] || 23) > 15) {
          const size = Number(ctx.font.match(/(\d+)px/)?.[1] || 23) - 1;
          ctx.font = `600 ${size}px ${MONO}`;
        }
        ctx.fillText(code, 88, footerTop + 80);
      }

      roundRect(ctx, qrX, qrY, qrCardSize, qrCardSize, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(228,189,99,.38)';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawQrCode(ctx, detailUrl, qrX + 12, qrY + 12, qrSize);
      ctx.fillStyle = 'rgba(245,240,228,.72)';
      ctx.font = `600 19px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('扫码查看阵容详情', qrX + qrCardSize / 2, qrY + qrCardSize + 28);
      ctx.textAlign = 'left';

      const footerLineY = H - 86;
      ctx.strokeStyle = 'rgba(255,255,255,.1)';
      ctx.beginPath();
      ctx.moveTo(64, footerLineY);
      ctx.lineTo(W - 64, footerLineY);
      ctx.stroke();
      ctx.fillStyle = 'rgba(245,240,228,.48)';
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText('数据来自腾讯《金铲铲之战》官方资料库 · 非官方玩家工具', 64, H - 42);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(228,189,99,.8)';
      ctx.font = `600 20px ${MONO}`;
      ctx.fillText('铲奕局 · 每一步，都有数', W - 64, H - 42);
      ctx.textAlign = 'left';

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('分享图生成失败');
      const safeName = (payload.lineup.name || '官方阵容').replace(/[\\/:*?"<>|\s]+/g, '');
      const fileName = `铲奕局-${safeName}.png`;
      setPreview({ url: URL.createObjectURL(blob), blob, fileName });
      toast('分享图已生成，可保存图片或复制图片', 'success');
    } catch (error) {
      console.error(error);
      toast('分享图生成失败，请稍后再试', 'error');
    } finally {
      setBusy(false);
    }
  }

  function savePreview() {
    if (!preview) return;
    const link = document.createElement('a');
    link.href = preview.url;
    link.download = preview.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast('分享图已保存', 'success');
    setPreview(null);
  }

  async function copyPreview() {
    if (!preview) return;
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('clipboard image unsupported');
      }
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': preview.blob }),
      ]);
      toast('图片已复制，可直接粘贴到聊天或社群分享', 'success');
    } catch (error) {
      console.error(error);
      toast('复制图片失败，请先保存图片后再发送', 'error');
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => void generate()} disabled={busy}>
        <ImageDown size={15} /> {busy ? '生成分享图…' : '生成分享图'}
      </button>
      {preview ? createPortal(
        <div
          className="modal-backdrop share-preview-backdrop"
          role="presentation"
          onMouseDown={() => setPreview(null)}
        >
          <div
            ref={previewRef}
            className="modal-card share-preview-card"
            role="dialog"
            aria-modal="true"
            aria-label="分享图预览"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button type="button" className="modal-x" onClick={() => setPreview(null)} aria-label="关闭预览" autoFocus>
              <X size={18} />
            </button>
            <div className="share-preview-head">
              <div>
                <h2>分享图预览</h2>
                <p>确认预览无误后，保存图片或复制图片。</p>
              </div>
            </div>
            <div className="share-preview-scroll">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview.url} alt="铲奕局阵容分享图预览" />
            </div>
            <div className="share-preview-actions">
              <button type="button" className="btn btn-primary" onClick={savePreview}>
                <Download size={15} /> 保存图片
              </button>
              <button type="button" className="btn" onClick={() => void copyPreview()} title="复制后可直接粘贴到聊天或社群">
                <Copy size={15} /> 复制图片
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setPreview(null)}>
                取消
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
