import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('shelf titles reserve two lines and truncate visually without losing metadata', async () => {
  const css = await readFile('src/features/vinyl/vinyl.css', 'utf8')
  const source = await readFile('src/features/vinyl/VinylApp.tsx', 'utf8')
  const rule = css.match(/\.vinyl-shelf-title\s*\{([^}]+)\}/)?.[1] ?? ''
  for (const declaration of [
    'display:-webkit-box', '-webkit-box-orient:vertical', '-webkit-line-clamp:2',
    'overflow:hidden', 'height:2.84em', 'line-height:1.42',
    'white-space:normal', 'overflow-wrap:anywhere'
  ]) assert.ok(rule.includes(declaration), declaration)
  assert.match(source, /className="vinyl-shelf-title" title=\{item.title\}>\s*\{vinylTitle\(item.title\)\}/)
  assert.match(source, /className="vinyl-shelf-record"\s*aria-label=\{item.title\}/)
  assert.match(css, /\.vinyl-result-main strong\s*\{[^}]*-webkit-line-clamp:2/)
})
