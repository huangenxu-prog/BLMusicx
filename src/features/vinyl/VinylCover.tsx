/** Original, locally drawn record sleeves. The stable collection ID selects
 * a palette and composition; no thumbnail fetching, image decoding or animation. */
const palettes = [
  ['#eee7d6', '#242d35', '#bd664e', '#bd9b6b'],
  ['#263f43', '#e4dec4', '#b67d51', '#92a9a1'],
  ['#6e3034', '#ebdbbb', '#d09575', '#391f2c'],
  ['#283b57', '#e3dbbd', '#a47d5c', '#8597aa'],
  ['#b8ab8e', '#39483e', '#9a563e', '#ede4cf'],
  ['#392e43', '#e2c6a1', '#a97779', '#696478'],
  ['#aa7157', '#f3e6c7', '#343f45', '#d3a17c'],
  ['#253a34', '#d8d9b4', '#c48c62', '#80937d']
] as const

export function sleeveStyle(id: string) {
  let hash = 2166136261
  for (const letter of id) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619)
  const value = hash >>> 0
  return {palette: value % palettes.length, design: (value >>> 8) % 6}
}

export function VinylCover({id, className = '', current = false}: Readonly<{id: string; className?: string; current?: boolean}>) {
  const {palette, design} = sleeveStyle(id)
  const [background, ink, accent, secondary] = palettes[palette]
  return (
    <span className={`vinyl-designed-cover ${className}`} aria-hidden="true" data-sleeve={`${palette}-${design}`}>
      <svg viewBox="0 0 160 160" width="160" height="160" role="presentation">
        <rect width="160" height="160" fill={background} />
        {design === 0 && (
          <g>
            <circle cx="108" cy="53" r="29" fill={accent} />
            <path d="M0 111 Q46 40 100 104 T160 90 V160 H0Z" fill={ink} />
            <path d="M0 135 Q41 69 91 127 T160 118 V160 H0Z" fill={secondary} />
            <path d="M0 146 Q46 95 102 146 T160 137 V160 H0Z" fill={ink} opacity=".35" />
          </g>
        )}
        {design === 1 && (
          <g>
            <rect x="22" y="22" width="116" height="116" rx="58" fill={ink} />
            <path d="M80 24 A56 56 0 0 0 80 136Z" fill={secondary} />
            <circle cx="80" cy="80" r="31" fill={accent} />
            <circle cx="80" cy="80" r="8" fill={background} />
            {[38, 45, 52].map(r => (
              <circle key={r} cx="80" cy="80" r={r} fill="none" stroke={background} strokeWidth=".65" opacity=".35" />
            ))}
          </g>
        )}
        {design === 2 && (
          <g>
            <path d="M0 0 H86 L0 86Z" fill={ink} />
            <path d="M160 0 V160 H42Z" fill={secondary} />
            <path d="M0 110 L110 0 H147 L0 147Z" fill={accent} />
            <circle cx="111" cy="112" r="25" fill={ink} />
            <circle cx="111" cy="112" r="11" fill={background} />
          </g>
        )}
        {design === 3 && (
          <g>
            <path d="M23 137V72a57 57 0 0 1 114 0v65Z" fill={ink} />
            <path d="M37 137V76a43 43 0 0 1 86 0v61Z" fill={secondary} />
            <path d="M52 137V82a28 28 0 0 1 56 0v55Z" fill={background} />
            <circle cx="80" cy="78" r="18" fill={accent} />
            <path d="M25 117 H135 M25 124 H135 M25 131 H135" stroke={ink} opacity=".55" fill="none" />
          </g>
        )}
        {design === 4 && (
          <g>
            <circle cx="48" cy="63" r="47" fill={ink} />
            <circle cx="112" cy="98" r="45" fill={accent} />
            <circle cx="92" cy="60" r="36" fill={secondary} opacity=".94" />
            <path d="M0 130 H160" stroke={ink} strokeWidth="2" opacity=".45" />
            <path d="M0 136 H160" stroke={ink} strokeWidth=".8" opacity=".3" />
          </g>
        )}
        {design === 5 && (
          <g>
            <path d="M0 36 C87 0 79 98 160 50 V0H0Z" fill={ink} />
            <path d="M0 63 C79 10 78 117 160 66 V95C71 145 80 30 0 103Z" fill={secondary} />
            <path d="M0 126 C86 65 88 169 160 114V160H0Z" fill={accent} />
            <circle cx="104" cy="53" r="17" fill={background} />
            <path d="M0 115C75 55 88 151 160 104" stroke={ink} strokeWidth="1.5" fill="none" opacity=".55" />
          </g>
        )}
        <rect x="6" y="6" width="148" height="148" rx="1" stroke={ink} strokeWidth=".7" opacity=".32" fill="none" />
        <g transform="translate(12 13)" fill="none" stroke={ink} opacity=".85">
          <circle cx="5" cy="5" r="4.5" strokeWidth=".9" />
          <circle cx="5" cy="5" r="1.1" strokeWidth=".8" />
        </g>
      </svg>
      {current && (
        <i className="vinyl-cover-playing">
          <i />
        </i>
      )}
    </span>
  )
}
