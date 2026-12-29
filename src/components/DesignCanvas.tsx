import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';

export const DESIGN_WIDTH = 375;
export const DESIGN_HEIGHT = 1140;

/** 以 375×1140 为基准等比缩放，桌面端上限 1 倍并居中；安全区由外层 shell 预留 */
export function useDesignScale(shellRef: Ref<HTMLDivElement>) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = (shellRef as { current: HTMLDivElement | null }).current;
    if (!el) return;

    const update = () => {
      const available = el.clientWidth;
      if (available > 0) setScale(Math.min(available / DESIGN_WIDTH, 1));
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [shellRef]);

  return scale;
}

function DesignBackdrop() {
  return (
    <svg
      className="design-backdrop"
      viewBox="0 0 375 1140"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="design-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF9F0" />
          <stop offset="1" stopColor="#FFF3DF" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="375" height="1140" fill="url(#design-bg)" />
      <circle cx="12" cy="215" r="25" fill="#F9D9D5" />
      <circle cx="370" cy="690" r="34" fill="#FFE37A" />
      <path d="M0 1080 Q38 1035 82 1085 Q110 1120 52 1140 L0 1140Z" fill="#FFD84F" />
      <path d="M285 1140 Q310 1084 375 1096 L375 1140Z" fill="#E9DDFB" />
      <path d="M0 1000 Q24 970 54 990 Q45 1022 0 1034Z" fill="#B9D98A" />
      <path d="M45 300 L47.5 307.5 L55 310 L47.5 312.5 L45 320 L42.5 312.5 L35 310 L42.5 307.5Z" fill="#FFD84F" />
      <path d="M235 322 L237.0 328.0 L243 330 L237.0 332.0 L235 338 L233.0 332.0 L227 330 L233.0 328.0Z" fill="#FFD84F" />
      <path d="M345 243 L346.75 248.25 L352 250 L346.75 251.75 L345 257 L343.25 251.75 L338 250 L343.25 248.25Z" fill="#FFD84F" />
      <path d="M35 753 L36.75 758.25 L42 760 L36.75 761.75 L35 767 L33.25 761.75 L28 760 L33.25 758.25Z" fill="#FFD84F" />
    </svg>
  );
}

interface DesignCanvasProps {
  children: ReactNode;
  canvasRef?: Ref<HTMLDivElement>;
}

export default function DesignCanvas({ children, canvasRef }: DesignCanvasProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const scale = useDesignScale(shellRef);

  return (
    <div className="viewport-shell" ref={shellRef}>
      <div
        className="canvas-slot"
        style={{ width: DESIGN_WIDTH * scale, height: DESIGN_HEIGHT * scale }}
      >
        <div
          className="canvas-scaler"
          style={{ transform: `scale(${scale})` }}
        >
          <div className="design-canvas" ref={canvasRef}>
            <DesignBackdrop />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function BrandHeader() {
  return (
    <>
      <span className="abs brand-dot-a" />
      <span className="abs brand-dot-b" />
      <span className="abs brand-title">水果人格</span>
    </>
  );
}
