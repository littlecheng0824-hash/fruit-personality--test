import { toPng } from 'html-to-image'

export async function exportCardAsPng(node: HTMLElement, filename: string): Promise<Blob> {
  const dataUrl = await toPng(node, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: '#FFFDF8',
  })
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return blob
}

export async function shareResultCard(node: HTMLElement, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
    try {
      const blob = await exportCardAsPng(node, filename)
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text })
        return 'shared'
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared'
    }
  }
  await exportCardAsPng(node, filename)
  return 'downloaded'
}
