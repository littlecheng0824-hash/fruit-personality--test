import { useRef, useState } from 'react';
import DesignCanvas, { BrandHeader } from './DesignCanvas';
import { saveOrShareResultCard, shareResultCard } from '../lib/exportImage';
import type { Evaluation } from '../types';

interface ResultProps {
  evaluation: Evaluation;
  onRestart: () => void;
  busy?: boolean;
  notice?: string | null;
  onDismissNotice?: () => void;
}

function splitFruitName(name: string): [string, string] {
  if (name.length <= 3) return [name, ''];
  if (name.length === 4) return [name.slice(0, 2), name.slice(2)];
  return [name.slice(0, 4), name.slice(4)];
}

function splitCatchphrase(text: string): [string, string] {
  const match = text.match(/[！？，。！?]/);
  if (match && match.index !== undefined && match.index >= 4) {
    const at = match.index + 1;
    return [text.slice(0, at), text.slice(at)];
  }
  const half = Math.ceil(text.length / 2);
  return [text.slice(0, half), text.slice(half)];
}

/** 按标点自然换行，完整保留原文，不截断 */
function toLines(text: string, maxCharsPerLine: number): string[] {
  const clean = text.replace(/\s+/g, '');
  const lines: string[] = [];
  let rest = clean;
  while (rest.length > maxCharsPerLine) {
    const window = rest.slice(0, maxCharsPerLine);
    const lastPunct = Math.max(
      window.lastIndexOf('，'),
      window.lastIndexOf('。'),
      window.lastIndexOf('；'),
      window.lastIndexOf('、'),
      window.lastIndexOf('！'),
      window.lastIndexOf('？'),
    );
    const cut = lastPunct >= Math.floor(maxCharsPerLine * 0.5) ? lastPunct + 1 : maxCharsPerLine;
    lines.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) lines.push(rest);
  return lines;
}

const INFO_ROWS = [
  { label: '关键词', icon: '⚡', bg: '#FFE7A5', field: 'keywords' as const },
  { label: '行为画像', icon: '★', bg: '#FFE1B8', field: 'behaviorProfile' as const },
  { label: '性格共鸣', icon: '♣', bg: '#D9EBC2', field: 'resonance' as const },
  { label: '暖心彩蛋', icon: '♥', bg: '#F8D5D5', field: 'warmEgg' as const },
];

const ROW_TOPS = [558, 632, 706, 780];

export default function Result({
  evaluation,
  onRestart,
  busy = false,
  notice: externalNotice = null,
  onDismissNotice,
}: ResultProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNotice, setExportNotice] = useState('');
  const isBusy = busy || exportBusy;
  const notice = externalNotice || exportNotice;
  const { main } = evaluation;

  const [titleLine1, titleLine2] = splitFruitName(main.fruitName);
  const [catchLine1, catchLine2] = splitCatchphrase(main.catchphrase);
  const hasWarmEgg = Boolean(main.warmEgg && main.warmEgg.trim());
  const filename = `水果人格-${main.fruitName}.png`;
  const shareText = `我是「${main.fruitName}」· ${main.name}！你是哪一颗水果？`;

  async function handleSave() {
    if (!canvasRef.current || isBusy) return;
    setExportBusy(true);
    setExportNotice('正在生成长图…');
    try {
      const outcome = await saveOrShareResultCard(canvasRef.current, filename, shareText);
      setExportNotice(outcome === 'shared' ? '已调起分享，可选保存图片～' : '长图已保存～');
    } catch {
      setExportNotice('生成长图失败，可以截图保存');
    } finally {
      setExportBusy(false);
    }
  }

  async function handleShare() {
    if (!canvasRef.current || isBusy) return;
    setExportBusy(true);
    setExportNotice('正在生成长图…');
    try {
      const outcome = await shareResultCard(canvasRef.current, filename, shareText);
      setExportNotice(outcome === 'shared' ? '已调起分享～' : '长图已保存，可直接分享');
    } catch {
      setExportNotice('分享中断了，可直接保存长图');
    } finally {
      setExportBusy(false);
    }
  }

  return (
    <DesignCanvas canvasRef={canvasRef}>
      <BrandHeader />
      <button
        type="button"
        className="header-btn header-share"
        aria-label="分享结果"
        disabled={isBusy}
        onClick={handleShare}
      >
        ↥
      </button>

      <div className="tilt-tag result-tag">你的水果人格是——</div>

      <img
        className="fruit-img"
        src={`/characters/${main.slug}.png`}
        alt={main.fruitName}
        style={{ left: 0, top: 160, width: 184, height: 220 }}
      />
      <img
        className="fruit-img"
        src={`/characters/${main.slug}.png`}
        alt=""
        style={{ left: 0, top: 1068, width: 82, height: 72 }}
      />

      <div className="abs result-title-line result-title-line-1">{titleLine1}</div>
      {titleLine2 && <div className="abs result-title-line result-title-line-2">{titleLine2}</div>}
      <div className="abs result-name-pill">{main.name}</div>
      <div className="abs result-subtitle">{main.subtitle}</div>

      <div className="abs result-catchphrase">
        <div>“ {catchLine1}</div>
        <div>{catchLine2} ”</div>
      </div>

      <div className="abs result-summary-pill">
        {toLines(main.corePersonality, 22).map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>

      {INFO_ROWS.map((row, index) => {
        const raw = main[row.field];
        const body = Array.isArray(raw) ? raw.slice(0, 2).join('；') : raw;
        if (!body || !body.trim()) return null;
        return (
          <div className="result-info-row" key={row.label} style={{ top: ROW_TOPS[index] }}>
            <span className="result-info-icon" style={{ background: row.bg }}>
              {row.icon}
            </span>
            <span className="result-info-label">{row.label}</span>
            <span className="result-info-body">{body}</span>
          </div>
        );
      })}

      <div className="abs result-quote-pill" style={{ top: hasWarmEgg ? 866 : 792 }}>
        {toLines(main.piercingSummary, 20).map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>

      <button
        type="button"
        className="result-action-btn result-save-btn"
        disabled={isBusy}
        onClick={handleSave}
      >
        ↓ 保存分享图
      </button>
      <button
        type="button"
        className="result-action-btn result-restart-btn"
        disabled={isBusy}
        onClick={onRestart}
      >
        {busy && !exportBusy ? '正在重新激活…' : '⟳ 再测一次'}
      </button>

      {notice && (
        <div
          className="abs toast"
          role="status"
          style={{ top: 1082, padding: '8px 14px', fontSize: 12, zIndex: 25 }}
          onClick={onDismissNotice}
        >
          {notice}
        </div>
      )}
    </DesignCanvas>
  );
}
