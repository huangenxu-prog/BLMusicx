import {useId} from 'react'
import {vinylTitle} from './vinylTitle'

/** One period-inspired sleeve construction, varied only by subdued label ink.
 * No fetched art, bitmap decoding, filters, animation, or physical protrusion. */
const palettes = [
  ['#aa8452', '#563e2a', '#e7d2a1'],
  ['#6b3433', '#3a1e24', '#dac3a1'],
  ['#34494e', '#202e34', '#d4d9c9'],
  ['#89764f', '#4e422e', '#ece0ba'],
  ['#4b5141', '#30382d', '#ddd5b8'],
  ['#55435a', '#342a3b', '#d7c7b6'],
  ['#a79a81', '#6a6150', '#f1e7cc'],
  ['#40566a', '#293943', '#dccfba']
] as const

export function sleeveStyle(id: string) {
  let hash = 2166136261
  for (const letter of id) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619)
  const value = hash >>> 0
  return {palette: value % palettes.length, design: (value >>> 8) % 6}
}

const shortText = (text: string, max: number) => {
  const values = Array.from(text.trim())
  return values.length > max ? values.slice(0, max - 1).join('') + '…' : values.join('')
}

/** Local, display-only excerpt of actual supplied metadata. Never guess that
 * an uploader is the recording artist, alter the full title, or query a source. */
export function sleeveText(title: string, uploaderName: string) {
  const clean = vinylTitle(title)
    .replace(/^\s*[【\[][^】\]]{0,60}(?:无损|音质|Hi-Res|高清)[^】\]]{0,20}[】\]]\s*/iu, '')
    .replace(/^(?:盘点|精选推荐|在[^《》]{0,18}(?:录音棚|录音室|音响)听)\s*/u, '')
    .replace(/\s*#[^#]+/gu, '')
    .trim()
  const compact = clean || title.trim()
  const leading = /^([\p{Script=Han}·]{2,7}?)(?=\s*(?:\d{1,4}首|热门|精选|经典|成名曲|金曲|[-–—·《（(]))/u.exec(compact)?.[1]
  const quoted = /《([^《》]{1,20})》/u.exec(compact)?.[1]
  const primary = shortText(leading || quoted || compact || uploaderName || '唱片', 6)
  return {caption: shortText(compact || '唱片', 15), primary, creator: shortText(uploaderName, 7)}
}

const grooves = [25, 27, 29, 31, 33, 35, 37, 39, 41, 43, 45, 47, 49, 51]
const paperLines = Array.from({length: 16}, (_, i) => i * 10 + 4)

export function VinylCover({id, title = '', uploaderName = '', className = '', current = false}: Readonly<{id: string; title?: string; uploaderName?: string; className?: string; current?: boolean}>) {
  const {palette, design} = sleeveStyle(id)
  const [label, labelShade, lettering] = palettes[palette]
  const text = sleeveText(title, uploaderName)
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_')
  const ref = (name: string) => `url(#${uid}-${name})`
  return (
    <span className={`vinyl-designed-cover ${className}`} aria-hidden="true" data-sleeve={`${palette}-${design}`}>
      <svg viewBox="0 0 160 160" width="160" height="160" role="presentation">
        <defs>
          <linearGradient id={uid + '-paper'} x1="0" y1="0" x2=".93" y2="1">
            <stop stopColor="#35312c" />
            <stop offset=".36" stopColor="#292724" />
            <stop offset="1" stopColor="#1d1e1f" />
          </linearGradient>
          <radialGradient id={uid + '-groove'} cx=".38" cy=".25" r=".85">
            <stop stopColor="#343436" />
            <stop offset=".53" stopColor="#15171a" />
            <stop offset="1" stopColor="#070809" />
          </radialGradient>
          <radialGradient id={uid + '-label'} cx=".31" cy=".27" r=".86">
            <stop stopColor={label} />
            <stop offset=".76" stopColor={label} />
            <stop offset="1" stopColor={labelShade} />
          </radialGradient>
          <linearGradient id={uid + '-light'} x1="0" y1="0" x2=".9" y2="1">
            <stop stopColor="#fff" stopOpacity=".11" />
            <stop offset=".36" stopColor="#fff" stopOpacity=".025" />
            <stop offset=".51" stopColor="#000" stopOpacity="0" />
            <stop offset=".8" stopColor="#000" stopOpacity=".22" />
          </linearGradient>
        </defs>
        <rect width="160" height="160" rx="2" fill={ref('paper')} />
        {paperLines.map((n, i) => (
          <path key={i} d={`M3 ${n}H157`} stroke="#e2c89f" strokeWidth=".35" opacity=".028" />
        ))}
        <rect x="5.5" y="5.5" width="149" height="149" rx="1" fill="none" stroke="#8a785c" strokeOpacity=".4" strokeWidth=".65" />
        <path d="M9 28V9h19M132 9h19v19M9 132v19h19M132 151h19v-19" fill="none" stroke="#bd9b6b" strokeWidth=".7" strokeOpacity=".42" />
        <text x="80" y="21" textAnchor="middle" fill="#c3aa80" fontFamily="Songti SC, Georgia, serif" fontSize="7.5" opacity=".9">
          {text.caption}
        </text>
        <circle cx="80" cy="82" r="54" fill="#0a0b0c" stroke="#847259" strokeOpacity=".5" strokeWidth=".8" />
        <circle cx="80" cy="82" r="51.5" fill={ref('groove')} />
        {grooves.map(r => (
          <circle key={r} cx="80" cy="82" r={r} fill="none" stroke={r % 4 === 1 ? '#818183' : '#525457'} opacity={r % 4 === 1 ? '.28' : '.22'} strokeWidth=".57" />
        ))}
        <circle cx="80" cy="82" r="51" fill={ref('light')} />
        <circle cx="80" cy="82" r="26.8" fill={ref('label')} stroke="#101012" strokeWidth=".75" />
        <circle cx="80" cy="82" r="24.2" fill="none" stroke={lettering} strokeOpacity=".63" strokeWidth=".5" />
        <circle cx="80" cy="82" r="21.9" fill="none" stroke={lettering} strokeOpacity=".26" strokeWidth=".35" />
        <g fill={lettering} fontFamily="Songti SC, Georgia, serif" textAnchor="middle" opacity=".95">
          <text x="80" y="75" fontSize="7.1" fontWeight="600">
            {text.primary}
          </text>
          {text.creator && (
            <text x="80" y="96" fontSize="5.7">
              {text.creator}
            </text>
          )}
        </g>
        <circle cx="80" cy="82" r="3.1" fill="#141517" stroke={lettering} strokeOpacity=".63" strokeWidth=".45" />
        <path d="M36 144H124" stroke="#8c785b" strokeOpacity=".5" strokeWidth=".7" />
      </svg>
      {current && (
        <i className="vinyl-cover-playing">
          <i />
        </i>
      )}
    </span>
  )
}
