import {describe, expect, it} from 'vitest'
import {vinylTitle} from '../src/features/vinyl/vinylTitle'

describe('BLMusicx display-only title cleanup', () => {
  it('removes demonstrably promotional suffixes', () => {
    expect(vinylTitle('浅岛【母带精选集】150首分P循环，首首好听')).toBe('浅岛 · 精选集')
    expect(vinylTitle('夜色微光【无损音质】')).toBe('夜色微光')
    expect(vinylTitle('深夜电台｜戴上耳机听')).toBe('深夜电台')
  })
  it('keeps meaningful titles and versions', () => {
    expect(vinylTitle('《首首好听》现场版')).toBe('《首首好听》现场版')
    expect(vinylTitle('夜色微光（Live）')).toBe('夜色微光（Live）')
    expect(vinylTitle('夜色微光，翻唱')).toBe('夜色微光 · 翻唱')
    expect(vinylTitle('完整版')).toBe('完整版')
  })
})
