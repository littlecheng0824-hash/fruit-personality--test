import { useState } from 'react';
import DesignCanvas, { BrandHeader } from './DesignCanvas';

interface FruitPlacement {
  slug: string;
  alt: string;
  left: number;
  top: number;
  width: number;
  height: number;
  z: number;
}

/** 6 只「呼吸感」群像：沿用提案 A 角色组合，套用正式版舒展版式 */
const HOME_FRUITS: FruitPlacement[] = [
  { slug: 'rambutan', alt: '炸毛红毛丹', left: -2, top: 225, width: 185, height: 185, z: 1 },
  { slug: 'banana', alt: '甜软香蕉', left: 154, top: 206, width: 290, height: 290, z: 2 },
  { slug: 'avocado', alt: '跃跃欲试牛油果', left: -58, top: 378, width: 215, height: 215, z: 3 },
  { slug: 'durian', alt: '带刺榴莲', left: 34, top: 321, width: 330, height: 330, z: 4 },
  { slug: 'bergamot', alt: '脑洞分叉佛手柑', left: 23, top: 537, width: 185, height: 185, z: 5 },
  { slug: 'raspberry', alt: '野生树莓', left: 183, top: 500, width: 220, height: 220, z: 6 },
];

const HOME_STARS = [
  { char: '✦', left: 76, top: 236, size: 13, color: '#FFD84F' },
  { char: '✧', left: 10, top: 332, size: 11, color: '#7350C8' },
  { char: '✦', left: 344, top: 495, size: 12, color: '#FFD84F' },
  { char: '◇', left: 18, top: 550, size: 12, color: '#F7B844' },
];

interface WelcomeProps {
  onStart: () => void;
  onReset: () => void;
  status?: import('../lib/api').LinkStatus | null;
  statusLoading?: boolean;
  busy?: boolean;
  notice?: string | null;
}

export default function Welcome({
  onStart,
  onReset,
  status,
  statusLoading = false,
  busy = false,
  notice = null,
}: WelcomeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const linkBlocked =
    status !== null && status !== undefined && status !== 'unused' && status !== 'active';
  const startDisabled = statusLoading || busy || linkBlocked;

  return (
    <DesignCanvas>
      <BrandHeader />
      <button
        type="button"
        className="header-btn header-menu"
        aria-label="测试说明"
        onClick={() => setMenuOpen(true)}
      >
        ☰
      </button>

      {/* 背景色块层：撑满画面的软装饰 */}
      <span className="abs cover-blob-pink" />
      <span className="abs cover-blob-green" />

      <div className="abs home-title">水果人格</div>
      <div className="abs home-subtitle">16 种水果 · 16 种生活</div>
      <svg
        className="abs"
        style={{ left: 190, top: 224, width: 85, height: 10 }}
        viewBox="0 0 85 10"
        aria-hidden="true"
      >
        <path d="M0 6 Q40 0 85 6" stroke="#FFD84F" strokeWidth="3" fill="none" />
      </svg>

      {HOME_FRUITS.map((fruit) => (
        <img
          key={fruit.slug}
          className="fruit-img"
          src={`/characters/${fruit.slug}.png`}
          alt={fruit.alt}
          style={{
            left: fruit.left,
            top: fruit.top,
            width: fruit.width,
            height: fruit.height,
            zIndex: fruit.z,
          }}
        />
      ))}
      {HOME_STARS.map((star, index) => (
        <span
          key={index}
          className="sparkle"
          style={{
            left: star.left,
            top: star.top,
            fontSize: star.size,
            color: star.color,
            zIndex: 7,
          }}
        >
          {star.char}
        </span>
      ))}

      <div className="abs home-cta-line home-cta-line-1">测测你的</div>
      <div className="abs home-cta-line home-cta-line-2">水果人格 →</div>
      <button
        type="button"
        className="abs home-start-btn"
        disabled={startDisabled}
        onClick={onStart}
      >
        {statusLoading ? '正在校验链接…' : busy ? '正在进入…' : '开始测试 ›'}
      </button>
      {notice && (
        <div className="abs welcome-notice" role="alert">
          {notice}
        </div>
      )}
      <div className="abs home-footer">◇ 原创题型&nbsp;&nbsp;&nbsp;&nbsp;♙ 无需注册&nbsp;&nbsp;&nbsp;&nbsp;ⓘ 结果仅供娱乐</div>

      {menuOpen && (
        <div
          className="abs"
          style={{
            inset: 0,
            background: 'rgba(41,36,61,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 30,
          }}
          onClick={() => setMenuOpen(false)}
        >
          <div
            style={{
              width: 300,
              padding: '26px 24px',
              borderRadius: 22,
              background: '#FFF9F0',
              textAlign: 'center',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 20, fontWeight: 800, color: '#7350C8', marginBottom: 12 }}>
              关于这个测试
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.9, color: '#29243D', marginBottom: 20 }}>
              48 道原创趣味题，从人际与边界、思维与认知、内在判断、行动与节奏四个维度，匹配属于你的 16 种水果人格。
              <br />
              结果仅供娱乐，随时可以重新开始。
            </div>
            <button
              type="button"
              style={{
                width: '100%',
                height: 44,
                borderRadius: 22,
                background: '#FFD84F',
                fontSize: 15,
                fontWeight: 800,
                color: '#29243D',
                marginBottom: 10,
              }}
              onClick={() => setMenuOpen(false)}
            >
              继续
            </button>
            <button
              type="button"
              style={{
                width: '100%',
                height: 44,
                borderRadius: 22,
                background: '#FFFFFF',
                border: '1.2px solid #7350C8',
                fontSize: 15,
                fontWeight: 800,
                color: '#7350C8',
              }}
              onClick={() => {
                onReset();
                setMenuOpen(false);
              }}
            >
              清空进度重来
            </button>
          </div>
        </div>
      )}
    </DesignCanvas>
  );
}
