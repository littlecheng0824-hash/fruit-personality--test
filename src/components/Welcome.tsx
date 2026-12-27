import { useState } from 'react'
import { PERSONALITIES } from '../data/personalities'
import { QUESTIONS } from '../data/questions'

interface WelcomeProps {
  onStart: (nickname: string) => void
}

export default function Welcome({ onStart }: WelcomeProps) {
  const [nickname, setNickname] = useState('')

  return (
    <main className="page welcome">
      <div className="hero-decor decor-a" aria-hidden="true">🍓</div>
      <div className="hero-decor decor-b" aria-hidden="true">🥝</div>
      <div className="hero-decor decor-c" aria-hidden="true">🍊</div>

      <div className="card welcome-card">
        <div className="eyebrow">FRUIT PERSONALITY TEST</div>
        <h1>你是哪一颗水果？</h1>
        <p className="lead">
          不必严肃作答，凭第一直觉就好。<br />
          48 道小小的问题，从四个维度，找到最像你的那一颗。
        </p>

        <div className="stat-row">
          <div className="stat"><strong>{QUESTIONS.length}</strong><span>道趣味题</span></div>
          <div className="stat"><strong>4</strong><span>个维度</span></div>
          <div className="stat"><strong>{PERSONALITIES.length}</strong><span>种水果人格</span></div>
        </div>

        <label className="nickname-field">
          <span>想让结果卡上怎么称呼你？（可留空）</span>
          <input
            type="text"
            maxLength={16}
            placeholder="比如：小莓"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
          />
        </label>

        <button className="primary-btn" type="button" onClick={() => onStart(nickname.trim())}>
          开始探索 <span aria-hidden="true">→</span>
        </button>
        <p className="footnote">约 3 分钟 · 无需登录 · 结果可生成专属长图</p>
      </div>
    </main>
  )
}
