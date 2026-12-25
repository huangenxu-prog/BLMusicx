import {describe,expect,it} from 'vitest'
import {vinylChapterTarget,vinylChapterMatch} from '../src/features/vinyl/vinylChapterMatch'
import {chapterPlayback} from '../src/domain/chapterSongs'
import type {Track} from '../src/domain/track'
import type {LyricCandidate} from '../src/domain/lyrics'

const track: Track = {id:'synthetic-album',title:'浅岛 - 唱片合集',artist:'浅岛',durationSeconds:900,liked:false,source:{provider:'bilibili',bvid:'BVTEST',cid:1,page:1}}
const chapters = [{startMs:0,title:'浅岛 - 夜色微光'},{startMs:200000,title:'浅岛 - 城市漫游'},{startMs:420000,title:'浅岛 - 浅色星球'}]
const candidate: LyricCandidate = {provider:'local',id:1,trackName:'城市漫游',artistName:'浅岛',albumName:'合成测试',duration:220,instrumental:false,syncedLyrics:'[00:02.00]合成测试一\n[00:05.00]合成测试二'}
describe('vinyl chapter lyric matching (synthetic metadata and lines only)',()=>{
  it('matches a track by chapter duration, then offsets timing to album clock',()=>{
    const target = vinylChapterTarget(track,chapters,1,true,900)!
    expect(target.song.durationSeconds).toBe(220)
    expect(target.song.title).toBe('城市漫游')
    const match = vinylChapterMatch(target,[candidate])!
    expect(match.title).toBe('城市漫游')
    expect(chapterPlayback([match],chapters,1,true,900)?.lines.map(line=>line.timeMs)).toEqual([202000,205000])
  })
  it('rejects unknown chapters, wrong songs or durations, and untimed lyrics',()=>{
    expect(vinylChapterTarget(track,[],0,true,900)).toBeUndefined()
    expect(vinylChapterTarget(track,[chapters[0]],0,true,900)).toBeUndefined()
    const target = vinylChapterTarget(track,chapters,1,true,900)!
    for (const bad of [{...candidate,trackName:'别的曲目'},{...candidate,duration:800},{...candidate,artistName:'其他歌手'},{...candidate,syncedLyrics:undefined,plainLyrics:'合成测试'}]) expect(vinylChapterMatch(target,[bad])).toBeUndefined()
  })
})
