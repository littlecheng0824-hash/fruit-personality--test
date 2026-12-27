import { useRef, useState } from 'react'
import { exportCardAsPng, shareResultCard } from '../lib/exportImage'
import type { Evaluation } from '../lib/scoring'
import type { DimensionKey } from '../types'

interface ResultProps {
  evaluation: Evaluation
  nickname: string
  onRestart: () => void
}

const BAR_LABELS: Record<DimensionKey, [string, string]> = {
  social: ['安静自守', '热络联结'],
  cognitive: ['条理务实', '脑洞发散'],
  judgment: ['原则笃定', '共情柔软'],
  rhythm: ['沉稳深耕', '即兴轻快'],
}

export default function Result({ evaluation, nickname, onRestart }: ResultProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const { personality, dimensions } = evaluation

  function filename() {
    const suffix = nickname ? `-${nickname}` : ''
    return `水果人格${suffix}-${personality.name}.png`
  }

  async function handleSave() {
    if (!cardRef.current || busy) return
    setBusy(true)
    setNotice('')
    try {
      await exportCardAsPng(cardRef.current, filename())
      setNotice('长图已保存，快去相册或下载文件夹看看～')
    } catch {
      setNotice('生成长图失败，可以试试截图保存这张卡片')
    } finally {
      setBusy(false)
    }
  }

  async function handleShare() {
    if (!cardRef.current || busy) return
    setBusy(true)
    setNotice('')
    try {
      const outcome = await shareResultCard(
        cardRef.current,
        filename(),
        `我是「${personality.name}」· ${personality.title}！你是哪一颗水果？`,
      )
      setNotice(outcome === 'shared' ? '已调起分享～' : '当前设备不支持直接分享，长图已保存')
    } catch {
      setNotice('分享中断了，可以直接保存长图再发')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page result">
      <div className="result-card" ref={cardRef}>
        <div className="result-top" style={{ background: personality.softBg }}>
          <div className="result-brand">FRUIT PERSONALITY TEST</div>
          {nickname && <div className="result-nickname">{nickname} 的水果人格是</div>}
          <div className="result-emoji" aria-hidden="true">{personality.emoji}</div>
          <div className="result-name">{personality.name}</div>
          <div className="result-title">{personality.title}</div>
          <p className="result-tagline">「{personality.tagline}」</p>
        </div>

        <div className="result-body">
          <section className="result-section">
            <h3>四维切片</h3>
            <div className="dimension-list">
              {dimensions.map((dim) => {
                const [low, high] = BAR_LABELS[dim.key]
                return (
                  <div className="dimension-row" key={dim.key}>
                    <div className="dimension-head">
                      <span className="dimension-name">{dim.name}</span>
                      <span className="dimension-label">{dim.label}</span>
                    </div>
                    <div className="dimension-track">
                      <div className="dimension-fill" style={{ width: `${dim.percent}%`, background: personality.accent }} />
                      <div className="dimension-dot" style={{ left: `${dim.percent}%`, background: personality.accent }} />
                    </div>
                    <div className="dimension-ends"><span>{low}</span><span>{high}</span></div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="result-section">
            <h3>关于这颗水果</h3>
            <p className="result-desc">{personality.description}</p>
          </section>

          <section className="result-section">
            <h3>你的隐藏天赋</h3>
            <ul className="strength-list">
              {personality.strengths.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>

          <section className="egg-box" style={{ borderColor: personality.accent }}>
            <div className="egg-label">🥳 暖心彩蛋</div>
            <p>{personality.egg}</p>
          </section>

          <section className="pairing">
            <span>推荐搭配</span>
            <strong>{personality.matchFruit}</strong>
          </section>

          <div className="result-footer">水果人格测试 · 找到属于你的那一颗</div>
        </div>
      </div>

      <div className="result-actions">
        <button className="primary-btn" type="button" onClick={handleSave} disabled={busy}>
          {busy ? '生成中…' : '保存结果长图'}
        </button>
        <button className="secondary-btn" type="button" onClick={handleShare} disabled={busy}>
          分享给朋友
        </button>
        <button className="text-btn" type="button" onClick={onRestart} disabled={busy}>
          再测一次
        </button>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
    </main>
  )
}
