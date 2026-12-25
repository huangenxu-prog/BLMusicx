import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('iOS system artwork uses only the local square vinyl sleeve and reuses its album palette', async () => {
  const root = 'native/ios-player/ios/Sources/'
  const player = await readFile(root + 'PlayerPlugin.swift', 'utf8')
  const cover = await readFile(root + 'VinylSystemArtwork.swift', 'utf8')
  const sleeve = await readFile('src/features/vinyl/VinylCover.tsx', 'utf8')
  const prepare = player.slice(player.indexOf('private func prepareArtwork('), player.indexOf('private func shuffleItems('))
  assert.match(prepare, /VinylSystemArtwork\.paletteIndex\(for: track\.source\.bvid\)/)
  assert.match(prepare, /guard artworkPalette != palette \|\| artwork == nil else/)
  assert.match(prepare, /MPMediaItemArtwork\(boundsSize: image\.size\)/)
  assert.doesNotMatch(prepare, /URLSession|coverUrl|URLRequest/)
  assert.match(cover, /width: 384, height: 384/)
  assert.match(cover, /format\.scale = 1/)
  assert.match(cover, /\(hash \^ UInt32\(codeUnit\)\) &\* 16777619/)
  const expected = [...sleeve.matchAll(/\['#([0-9a-f]{6})',/g)].map(match => match[1])
  const colors = cover.match(/labelColors: \[UInt32\] = \[([\s\S]*?)\]/)[1]
  assert.deepEqual([...colors.matchAll(/0x([0-9a-f]{6})/g)].map(match => match[1]), expected)
  assert.match(player, /info\[MPMediaItemPropertyArtwork\] = artwork/)
  assert.match(player, /artworkPalette = nil\s+artwork = nil\s+systemMedia\.info\.nowPlayingInfo = nil/)
})
