import { toPng } from 'html-to-image';

/** 导出前确保画布内图片已解码，避免手机端漏画水果 */
async function waitForImages(node: HTMLElement) {
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // 解码失败时仍继续导出
        }
      }
    }),
  );
}

export async function exportCardAsPng(node: HTMLElement, filename: string): Promise<Blob> {
  await waitForImages(node);
  const dataUrl = await toPng(node, {
    cacheBust: false,
    pixelRatio: 2,
    backgroundColor: '#FFFDF8',
    filter: (el) => {
      if (!(el instanceof HTMLElement)) return true;
      return !el.classList.contains('toast') && !el.classList.contains('header-share');
    },
  });
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob;
}

export async function shareResultCard(node: HTMLElement, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
    try {
      const blob = await exportCardAsPng(node, filename);
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return 'shared';
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
    }
  }
  await exportCardAsPng(node, filename);
  return 'downloaded';
}

/** 手机端优先走系统分享（可存相册），不支持时才下载 */
export async function saveOrShareResultCard(
  node: HTMLElement,
  filename: string,
  text: string,
): Promise<'shared' | 'downloaded'> {
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile && 'share' in navigator && 'canShare' in navigator) {
    return shareResultCard(node, filename, text);
  }
  await exportCardAsPng(node, filename);
  return 'downloaded';
}
