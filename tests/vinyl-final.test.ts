import {describe, expect, it} from 'vitest'
import {sleeveStyle} from '../src/features/vinyl/VinylCover'
import {firstSongQuery} from '../src/domain/songIdentity'
import {chooseAutomaticLyrics} from '../src/domain/automaticLyrics'
import type {Track} from '../src/domain/track'
describe('BLMusicx final edition, local sleeve and part identity', () => {
  it('generates stable original covers by collection, with varied palettes and compositions', () => {
    const ids = Array.from({length: 24}, (_, i) => 'BVTEST' + i)
    const designs = ids.map(sleeveStyle)
    expect(designs).toEqual(ids.map(sleeveStyle))
    expect(new Set(designs.map(x => x.palette)).size).toBeGreaterThan(3)
    expect(new Set(designs.map(x => x.design)).size).toBeGreaterThan(3)
  })
  it('removes a source part marker and distinguishes singer from uploader', () => {
    const track: Track = {id: 'fixture-p1', title: '[P001]虚构艺人 - 雨后微光', artist: '频道上传者', source: {provider: 'bilibili', bvid: 'BVFIXTURE', cid: 1, page: 1, uploaderName: '频道上传者'}, durationSeconds: 219, liked: false}
    const query = firstSongQuery(track)
    expect(query).toEqual({title: '雨后微光', artist: '虚构艺人'})
    expect(firstSongQuery({...track, title: '[P001]洋澜一 - 谁', artist: '皓晨音乐', source: {...track.source, uploaderName: '皓晨音乐'}})).toEqual({title: '谁', artist: '洋澜一'})
    const candidate = {provider: 'local' as const, id: 1, trackName: '雨后微光', artistName: '虚构艺人', albumName: '测试专辑', duration: 219, instrumental: false, syncedLyrics: '[00:01.00]离线测试文字'}
    expect(chooseAutomaticLyrics(track, [candidate], query)).toEqual(candidate)
    expect(chooseAutomaticLyrics(track, [{...candidate, artistName: '频道上传者'}], query)).toBeUndefined()
  })
})
