import {useQuery} from '@tanstack/react-query'
import {usePlaybackChapters} from '../chapters/usePlaybackChapters'
import {searchBuiltInLyrics} from '../lyrics/lyricSearch'
import {boundSong, chapterPlayback, replaceChapterSong} from '../../domain/chapterSongs'
import {chapterIndexAt} from '../../domain/playbackChapters'
import type {Track} from '../../domain/track'
import {accountQueryKey} from '../../services/queryKeys'
import {usePlayerStore} from '../player/playerStore'
import {isPlaybackOffline} from '../player/offlinePlayback'
import {vinylChapterMatch, vinylChapterTarget} from './vinylChapterMatch'
import {assessSongRecognition} from '../../domain/songIdentity'

/** Reuse the official/local chapter directory and the existing lyric provider.
 * Only match the currently playing chapter, only while the player is visible.
 * Do not download/decode audio or start costly audio-alignment work. */
export function useVinylChapterLyrics(track: Track | null, active: boolean) {
  const duration = usePlayerStore(s => s.durationSeconds)
  const status = usePlayerStore(s => s.status)
  const compilation = Boolean(track && (duration >= 600 || track.durationSeconds >= 600 || track.chapterContext || assessSongRecognition(track).compilation))
  const model = usePlaybackChapters(active && compilation, false)
  const official = model.origin === 'official'
  const index = model.activeIndex
  const item = model.items[index]
  const snapshot = model.songLibrary.query.data
  const bound = snapshot && boundSong(snapshot.songs, model.items, index, official)
  const target = track && vinylChapterTarget(track, model.items, index, official, model.duration)
  const query = useQuery({
    queryKey: accountQueryKey('vinyl-chapter-lyric', track?.id, model.origin, item?.startMs, item?.title, target?.song.durationSeconds),
    enabled: Boolean(active && status === 'playing' && !isPlaybackOffline() && target && snapshot && !bound && model.origin),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({signal}) => {
      if (!target || !snapshot || !model.origin) return null
      const valid = () => !signal.aborted && model.isCurrent() && chapterIndexAt(model.items, usePlayerStore.getState().progressSeconds * 1000) === index
      if (!valid()) return null
      const result = await searchBuiltInLyrics({...target.query,durationSeconds:target.song.durationSeconds,resolvedQuery:Boolean(target.query.artist),signal})
      if (!valid()) return null
      const match = vinylChapterMatch(target,result.candidates)
      if (!match) return null
      const rows = replaceChapterSong(snapshot.songs,undefined,match,false)
      // The original library save verifies account, source, directory and revision.
      // Never overwrite existing manual matches or write data after changing tracks.
      try { await model.songLibrary.save(snapshot,rows,valid) } catch { return null }
      return valid() ? chapterPlayback(rows,model.items,index,official,model.duration) ?? null : null
    }
  })
  const isChapter = Boolean(item && model.items.length > 1)
  return {isChapter, compilation, song: isChapter ? model.song ?? query.data ?? undefined : undefined, title: isChapter ? item.title : '', matching: query.isFetching}
}
