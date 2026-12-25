/**
 * Presentation-only promotional cleanup. Never use the result for search,
 * source identity, metadata writeback, or lyric matching. Preserve quoted
 * song names, artist identities and explicit version markers.
 */
const promotional = ['母带无损', 'hi-res无损', 'hi-res', 'hires', '无损音质', '高清音质', '超高音质', '首首好听', '每一首都好听', '每首都好听', '戴上耳机', '戴上耳机听', '一口气听完', '沉浸式听歌', '建议收藏', '值得收藏', '循环播放', '完整版', '纯享版']
const presentation = ['母带精选集', '无损精选集', '高清精选集', 'hi-res精选集', 'hires精选集', '高音质精选集']
const pairs: Readonly<Record<string, string>> = {'【': '】', '[': ']', '（': '）', '(': ')'}
const keepVersion = (text: string) => ['现场', 'live', '翻唱', '混音', '伴奏', '重制'].some(word => text.toLowerCase().includes(word))

function stripTags(text: string): string {
  let result = ''
  for (let i = 0; i < text.length; i++) {
    const closing = pairs[text[i]]
    if (!closing) {
      result += text[i]
      continue
    }
    // Bound work for malformed / nested labels and do not discard unknown
    // bracketed text, especially a meaningful album title.
    const lookahead = text.slice(i + 1, i + 161)
    const offset = lookahead.indexOf(closing)
    if (offset < 0) {
      result += text[i]
      continue
    }
    const tag = lookahead.slice(0, offset).trim().toLowerCase()
    if (presentation.includes(tag)) result += ' · 精选集'
    else if (!promotional.includes(tag)) result += text.slice(i, i + offset + 2)
    i += offset + 1
  }
  return result
}

function stripTrailingNoise(text: string) {
  let value = text.trim()
  for (const suffix of ['分P循环播放', '分P循环', '分p循环播放', '分p循环']) {
    if (!value.endsWith(suffix)) continue
    value = value.slice(0, -suffix.length).trimEnd()
    if (value.endsWith('首')) {
      let cursor = value.length - 1
      while (cursor > 0 && /\d/u.test(value[cursor - 1])) cursor--
      if (cursor < value.length - 1) value = value.slice(0, cursor).trimEnd()
    }
    break
  }
  for (const phrase of promotional) {
    const suffix = ' ' + phrase
    if (value.toLowerCase().endsWith(suffix)) {
      value = value.slice(0, -suffix.length).trimEnd()
      break
    }
  }
  while (['·', '｜', '|', '，', ',', '；', ';'].some(char => value.endsWith(char))) value = value.slice(0, -1).trimEnd()
  return value
}

export function vinylTitle(original: string): string {
  const source = original.trim()
  if (!source) return source
  const quoted: string[] = []
  let display = source.replace(/《[^《》]+》|「[^「」]+」|“[^“”]+”/gu, text => {
    quoted.push(text)
    return `\uE000${quoted.length - 1}\uE001`
  })
  display = stripTags(display)
  display = display
    .split(/[，,｜|；;]+/u)
    .filter((part, index) => index === 0 || !promotional.some(word => part.toLowerCase().includes(word)) || part.includes('\uE000') || keepVersion(part))
    .map(stripTrailingNoise)
    .filter(Boolean)
    .join(' · ')
    .replace(/\s{2,}/gu, ' ')
    .trim()
  return display.replace(/\uE000(\d+)\uE001/gu, (_, index: string) => quoted[Number(index)] ?? '') || source
}
