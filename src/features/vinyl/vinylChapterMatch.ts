import {chooseAutomaticLyrics} from '../../domain/automaticLyrics'
import {applyChapterLyrics, chapterLength, songDraft} from '../../domain/chapterSongs'
import {hasTimedLyrics} from '../../domain/lrc'
import type {PlaybackChapter} from '../../domain/playbackChapters'
import type {Track} from '../../domain/track'
import type {LyricCandidate} from '../../domain/lyrics'
import {songTextIdentity} from '../../domain/songIdentity'

/** A compilation's video title/duration belong to the album, not its song. */
export function vinylChapterTarget(track: Track, chapters: readonly PlaybackChapter[], index: number, official: boolean, duration: number) {
  if (index < 0 || !chapters[index] || chapters.length < 2) return undefined
  let draft = songDraft(chapters[index], official, undefined, track.videoTitle || track.title)
  // A known parent artist disambiguates a two-sided chapter credit. Never
  // infer artist from the uploader; keep original recognition for other titles.
  const artist = track.artist?.trim()
  const sides = chapters[index].title.replace(/\s+/gu,' ').split(/ [-–—] /u).map(value=>value.trim())
  if (artist && sides.length === 2) {
    if (songTextIdentity(sides[0]) === songTextIdentity(artist)) draft = {...draft,title:sides[1],artist}
    else if (songTextIdentity(sides[1]) === songTextIdentity(artist)) draft = {...draft,title:sides[0],artist}
  }
  const seconds = chapterLength(chapters,index,duration)
  if (!draft.title.trim() || seconds < 30 || seconds > 900) return undefined
  const song = {...track, title:draft.title, displayTitle: draft.title, artist:draft.artist, durationSeconds: seconds, source:{...track.source,uploaderName:undefined}}
  return {draft, song, query:{title:draft.title, artist:draft.artist}}
}

export function vinylChapterMatch(target: NonNullable<ReturnType<typeof vinylChapterTarget>>, candidates: LyricCandidate[]) {
  const eligible = candidates.filter(candidate => candidate.duration > 0 && hasTimedLyrics(candidate.syncedLyrics))
  const best = chooseAutomaticLyrics(target.song, eligible, target.query)
  return best ? applyChapterLyrics(target.draft,best,true) : undefined
}
