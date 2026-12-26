import { useEffect, useRef, useState } from 'react'
import s from './hero-story.module.css'

const chinese = [
  ['孩子收藏的是一张张', '动物卡片', '，', '你收藏的是一段段', '童年时光', '。'],
  ['孩子走走停停，是为了看清', '这个世界', '，', '你放慢脚步，是为了陪他', '慢慢长大', '。'],
  ['孩子第一次认识了', '这个世界', '，', '你透过他的眼睛，', '又认识了一次', '。'],
]
const english = [
  ['Your child collects ', 'animal cards', '.', 'You collect ', 'memories', ' of them growing up.'],
  ['They stop to see ', 'the world', '.', 'You slow down to watch them ', 'grow', '.'],
  ['They see the world for ', 'the first time', '.', 'Through their eyes, ', 'so do you', '.'],
]

export function HeroStory({ zh }: { zh: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [running, setRunning] = useState(false)
  const [turn, setTurn] = useState(0)
  const stories = zh ? chinese : english

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setRunning(!!entry?.isIntersecting))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className={s.story} data-running={running} data-initial={turn === 0}>
      {stories.map(([first, highlight, middle, second, ending, tail], index) => (
        <p key={index} aria-hidden={index !== turn % stories.length}>
          <span className={s.lead}>
            <span onAnimationEnd={() => setTurn((value) => value + 1)}>{first}</span>
          </span>
          <strong>
            <span>{highlight}</span>
          </strong>
          <span>{middle}</span>
          <br />
          <span className={s.lead}>
            <span>{second}</span>
          </span>
          <strong>
            <span>{ending}</span>
          </strong>
          <span>{tail}</span>
        </p>
      ))}
    </div>
  )
}
