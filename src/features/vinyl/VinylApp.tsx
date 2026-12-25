import {useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent} from 'react'
import {useInfiniteQuery, useQuery, useQueryClient} from '@tanstack/react-query'
import {ChevronLeft, Disc, Heart, Library, ListMusic, LoaderCircle, Pause, Play, Search, Settings, SkipBack, SkipForward, X} from '../../shared/icons'
import {MobilePage} from '../../shared/MobilePage'
import {PageFrame} from '../../shared/Frames'
import {focusReturn, trapTab} from '../../shared/overlayFocus'
import {useOverlayDismiss} from '../../shared/useOverlayDismiss'
import {useVinylHorizontalDeck} from './useVinylHorizontalDeck'
import {VinylCover, sleeveText} from './VinylCover'
import {TrackLyricsDialog} from '../lyrics/TrackLyricsDialog'
import {QueueList} from '../player/QueueList'
import {QueuePlaylistActions} from '../player/queuePresentation'
import {PlaybackModeButton} from '../player/PlaybackModeButton'
import {PlaybackProgressBar} from '../player/PlayerProgress'
import {currentPlaybackSessionKey, playbackSessionKey} from '../player/playbackSession'
import {PlaybackErrorText} from '../player/PlaybackError'
import {startPlaybackOnLaunch, reloadCurrentAudioSource, logicalPlaybackIdentity, usePlayerStore} from '../player/playerStore'
import {connectMediaSession} from '../player/mediaSession'
import {useCollectionCatalog} from '../collections/useCollectionCatalog'
import {CollectionRemovalDialog} from '../collections/CollectionRemovalDialog'
import {AccountControl} from '../account/AccountControl'
import {PlaybackSettings} from '../lyrics/PlaybackSettings'
import {ResumeSettings} from '../settings/ResumeSettings'
import {LoudnessSettings} from '../settings/LoudnessSettings'
import {PlaybackCacheSettings} from '../settings/PlaybackCacheSettings'
import {VideoAccessBadge} from '../../shared/VideoAccessBadge'
import {formatDuration} from '../../shared/time'
import {accountEpoch} from '../../services/accountScope'
import {accountQueryKey} from '../../services/queryKeys'
import {changeCollection, listCollections, type Collection} from '../../services/collections'
import {commandErrorMessage, getStoredLyrics, inDesktopShell, searchBilibili} from '../../services/desktopApi'
import {canManageVisibility, projectVisibility, videoScope} from '../../domain/contentVisibility'
import {useVisibilityRules} from '../../services/contentVisibility'
import {lyricAt, storedLyricLines} from '../../domain/lyricTimeline'
import {retryOnceUnlessBiliPaused} from '../../services/biliRequestStatus'
import {trackSubtitle} from '../../domain/sourceTitle'
import type {BiliSearchItem} from '../../domain/bilibili'
import type {Track} from '../../domain/track'
import {vinylTitle} from './vinylTitle'
import {useVinylChapterLyrics} from './useVinylChapterLyrics'
import './vinyl.css'

function subscribePageVisibility(change: () => void) {
  document.addEventListener('visibilitychange', change)
  return () => document.removeEventListener('visibilitychange', change)
}
const pageVisible = () => !document.hidden
const noProgressSubscription = () => () => undefined
const progressSnapshot = () => usePlayerStore.getState().progressSeconds
const wholeSecondSnapshot = () => Math.floor(progressSnapshot())

function subscribeAccount(change: () => void) {
  window.addEventListener('bilimusic-account-changing', change)
  return () => window.removeEventListener('bilimusic-account-changing', change)
}

function useShelf() {
  const epoch = useSyncExternalStore(subscribeAccount, accountEpoch, accountEpoch)
  const query = useQuery({queryKey: accountQueryKey('collections'), queryFn: listCollections})
  return {epoch, query, records: (query.data?.items ?? []).filter(item => !item.bvid.startsWith('up:'))}
}

function albumFromSearch(item: BiliSearchItem): Collection {
  return {bvid: item.bvid, folderId: '', title: item.title, coverUrl: item.coverUrl, uploaderName: item.uploaderName}
}

function albumFromTrack(track: Track, reference?: string): Collection {
  const series = track.sourceTitleContext?.season
  if (series && reference === `season:${series.uploaderId}:${series.id}`) return {bvid: `season:${series.uploaderId}:${series.id}`, folderId: '', title: series.title, coverUrl: series.coverUrl, uploaderName: series.uploaderName}
  return {bvid: track.source.bvid, folderId: '', title: track.videoTitle || track.sourceTitleContext?.videoTitle || track.title, coverUrl: track.coverUrl || '', uploaderName: track.source.uploaderName || track.artist || ''}
}

function AlbumHeart({album, className = ''}: Readonly<{album: Collection; className?: string}>) {
  const {records, query} = useShelf()
  const client = useQueryClient()
  const saved = records.some(item => item.bvid === album.bvid)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  async function save() {
    const epoch = accountEpoch()
    setBusy(true)
    setError('')
    try {
      await changeCollection('save', album.bvid, '', album)
      if (epoch === accountEpoch()) await client.invalidateQueries({queryKey: accountQueryKey('collections')})
    } catch (cause) {
      if (epoch === accountEpoch()) setError(commandErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className={`vinyl-icon vinyl-heart ${className}`} aria-label={saved ? '移出唱片架' : '收入唱片架'} aria-pressed={saved} disabled={busy || query.isLoading} onClick={() => (saved ? setRemoving(true) : void save())}>
        <Heart size={24} fill={saved ? 'currentColor' : 'none'} strokeWidth={1.5} />
      </button>
      {removing && <CollectionRemovalDialog item={album} onClose={() => setRemoving(false)} />}
      {error && (
        <small className="vinyl-error" role="alert">
          {error}
        </small>
      )}
    </>
  )
}

function Tonearm({progress, playing}: Readonly<{progress: number; playing: boolean}>) {
  const angle = Math.min(1, Math.max(0, progress)) * 24
  return (
    <svg className="vinyl-tonearm" viewBox="0 0 400 400" aria-hidden="true">
      <defs>
        <linearGradient id="vinyl-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#33363a" />
          <stop offset=".34" stopColor="#f3f0e9" />
          <stop offset=".53" stopColor="#92979b" />
          <stop offset=".78" stopColor="#525559" />
          <stop offset="1" stopColor="#c0c1bd" />
        </linearGradient>
        <radialGradient id="vinyl-pivot">
          <stop stopColor="#ced1d3" />
          <stop offset=".35" stopColor="#8e9092" />
          <stop offset=".72" stopColor="#424548" />
          <stop offset="1" stopColor="#aeb1b2" />
        </radialGradient>
      </defs>
      <circle cx="352" cy="33" r="28" fill="#07090b" stroke="#37393c" strokeWidth="1.5" />
      <g className="vinyl-arm-motion" transform={`rotate(${angle + (playing ? 0 : -2)} 352 33)`}>
        <path d="M352 34 C327 104 363 172 337 232 Q321 263 288 294" stroke="#070809" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d="M352 34 C327 104 363 172 337 232 Q321 263 288 294" stroke="url(#vinyl-metal)" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M284 286 L302 298 L277 328 L259 315 Z" fill="url(#vinyl-metal)" stroke="#54585a" strokeWidth="1" />
        <path d="M259 315 L271 325 L263 336 L253 328 Z" fill="#a6793f" stroke="#e7be7b" strokeWidth="1.8" />
      </g>
      <circle cx="352" cy="33" r="25" fill="url(#vinyl-pivot)" stroke="#c4c6c5" strokeWidth="1.2" />
      <path d="M352 9 V57 M328 33 H376 M335 16 L369 50 M369 16 L335 50" stroke="#f4f5f4" strokeOpacity=".09" />
    </svg>
  )
}

function VinylTonearm({active, playing}: Readonly<{active: boolean; playing: boolean}>) {
  const duration = usePlayerStore(s => s.durationSeconds)
  const seconds = useSyncExternalStore(active ? usePlayerStore.subscribe : noProgressSubscription, wholeSecondSnapshot)
  return <Tonearm progress={duration > 0 ? seconds / duration : 0} playing={playing} />
}

function VinylProgress({active}: Readonly<{active: boolean}>) {
  const position = useSyncExternalStore(active ? usePlayerStore.subscribe : noProgressSubscription, progressSnapshot)
  const duration = usePlayerStore(s => s.durationSeconds)
  const id = usePlayerStore(s => s.current?.id)
  const sessionKey = usePlayerStore(s => playbackSessionKey(logicalPlaybackIdentity(), s))
  return <PlaybackProgressBar position={position} duration={duration} trackId={id} sessionKey={sessionKey} getSessionKey={currentPlaybackSessionKey} onSeek={seconds => usePlayerStore.getState().seek(seconds)} />
}

function VinylLyrics({track, active, onMatch}: Readonly<{track: Track | null; active: boolean; onMatch: () => void}>) {
  const client = useQueryClient()
  const result = useQuery({queryKey: accountQueryKey('vinyl-lyrics', track?.id), queryFn: () => getStoredLyrics(track!.id), enabled: !!track && inDesktopShell, retry: false})
  const saved = result.data
  const manualWholeTrack = Boolean(saved?.selectedManually && saved.rawText)
  const chapter = useVinylChapterLyrics(track, active && !manualWholeTrack)
  const useChapter = chapter.isChapter && !manualWholeTrack
  const lines = useMemo(() => (useChapter ? (chapter.song?.timed ? chapter.song.lines : []) : saved ? storedLyricLines(saved) : []), [saved, useChapter, chapter.song])
  const bias = useChapter ? 0 : saved?.biasMs || 0
  useEffect(() => {
    function refresh() {
      void client.invalidateQueries({queryKey: accountQueryKey('vinyl-lyrics', track?.id)})
    }
    window.addEventListener('bilimusic-lyrics-updated', refresh)
    return () => window.removeEventListener('bilimusic-lyrics-updated', refresh)
  }, [client, track?.id])
  // Only the actual lyric index is reactive, not every fractional playback tick.
  const index = useSyncExternalStore(active ? usePlayerStore.subscribe : noProgressSubscription, () => Math.max(0, lyricAt(lines, progressSnapshot() * 1000 - bias)))
  return (
    <button type="button" className="vinyl-lyrics" aria-label={lines.length ? '更换歌词' : '匹配歌词'} disabled={!track} onClick={onMatch}>
      <span>{lines[index]?.text || (chapter.matching ? '匹配当前曲目歌词…' : chapter.title || (track ? '暂无歌词 · 点击匹配' : '选一张喜欢的唱片'))}</span>
      <span>{lines[index + 1]?.text || '\u00a0'}</span>
    </button>
  )
}

function VinylPlayer({onShelf, onSettings, onQueue, onMatch, selectedAlbum, active}: Readonly<{onShelf: () => void; onSettings: () => void; onQueue: () => void; onMatch: () => void; selectedAlbum?: Collection; active: boolean}>) {
  const track = usePlayerStore(s => s.current)
  const status = usePlayerStore(s => s.status)
  const error = usePlayerStore(s => s.error)
  const reference = usePlayerStore(s => s.queueSource?.collectionRef)
  const {records} = useShelf()
  const fallbackAlbum = track ? albumFromTrack(track, reference) : undefined
  const album = records.find(item => item.bvid === fallbackAlbum?.bvid) || (selectedAlbum?.bvid === fallbackAlbum?.bvid ? selectedAlbum : undefined) || fallbackAlbum
  const playing = status === 'playing'
  const busy = status === 'resolving' || status === 'buffering'
  const recordText = track ? sleeveText((track.displayTitle || track.title).replace(/^\s*[\[【]P\s*\d{1,5}[\]】]\s*/i, ''), track.artist || track.source.uploaderName || '') : undefined
  return (
    <main className="vinyl-player" data-render-active={active}>
      <header className="vinyl-header">
        <button type="button" className="vinyl-glass vinyl-icon" aria-label="唱片架" onClick={onShelf}>
          <Library size={23} strokeWidth={1.5} />
        </button>
        <h1>正在播放</h1>
        <button type="button" className="vinyl-glass vinyl-icon" aria-label="设置" onClick={onSettings}>
          <Settings size={23} strokeWidth={1.5} />
        </button>
      </header>
      <div className="vinyl-stage" aria-hidden="true">
        <div className={`vinyl-record ${playing ? 'vinyl-spinning' : ''}`}>
          <span className="vinyl-record-label">
            {recordText && (
              <>
                <span className="vinyl-record-label-title">{recordText.primary}</span>
                {recordText.creator && <span className="vinyl-record-label-creator">{recordText.creator}</span>}
              </>
            )}
          </span>
          <i className="vinyl-record-spindle" />
        </div>
        <VinylTonearm active={active} playing={playing} />
      </div>
      <div className="vinyl-main-meta">
        <div className="vinyl-song-text">
          <h2 title={track?.title}>{vinylTitle(track?.displayTitle || track?.title || '未播放')}</h2>
          <p>{track ? trackSubtitle(track) || track.source.uploaderName : 'BLMusicx'}</p>
        </div>
        {album && <AlbumHeart key={album.bvid} album={album} />}
      </div>
      <VinylLyrics track={track} active={active} onMatch={onMatch} />
      {error && (
        <div className="vinyl-error">
          <PlaybackErrorText issue={error} />
        </div>
      )}
      <div className="vinyl-progress">
        <VinylProgress active={active} />
      </div>
      <div className="vinyl-transport">
        <button className="vinyl-icon" aria-label="上一首" disabled={!track} onClick={() => void usePlayerStore.getState().previous()}>
          <SkipBack size={30} fill="currentColor" strokeWidth={1} />
        </button>
        <button className="vinyl-play vinyl-glass" aria-label={track ? (playing || busy ? '暂停' : '播放') : '选择唱片'} onClick={() => (track ? void usePlayerStore.getState().toggle() : onShelf())}>
          {busy ? <LoaderCircle className="vinyl-loading" size={30} /> : playing ? <Pause size={34} fill="currentColor" strokeWidth={1} /> : <Play size={34} fill="currentColor" strokeWidth={1} />}
        </button>
        <button className="vinyl-icon" aria-label="下一首" disabled={!track} onClick={() => void usePlayerStore.getState().next()}>
          <SkipForward size={30} fill="currentColor" strokeWidth={1} />
        </button>
      </div>
      <div className="vinyl-footer">
        <PlaybackModeButton />
        <button type="button" className="vinyl-icon" aria-label="播放队列" onClick={onQueue}>
          <ListMusic size={25} strokeWidth={1.5} />
        </button>
      </div>
    </main>
  )
}

function ShelfRecord({item, current, onSelect, onRemove}: Readonly<{item: Collection; current: boolean; onSelect: () => void; onRemove: () => void}>) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const coordinate = useRef<{x: number; y: number} | undefined>(undefined)
  const consumed = useRef(false)
  function cancel() {
    clearTimeout(timer.current)
    coordinate.current = undefined
  }
  useEffect(() => cancel, [])
  function start(event: PointerEvent<HTMLButtonElement>) {
    consumed.current = false
    cancel()
    if (event.button !== 0) return
    coordinate.current = {x: event.clientX, y: event.clientY}
    timer.current = setTimeout(() => {
      consumed.current = true
      onRemove()
    }, 620)
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const point = coordinate.current
    if (point && Math.hypot(event.clientX - point.x, event.clientY - point.y) >= 10) cancel()
  }
  return (
    <button
      type="button"
      className="vinyl-shelf-record"
      aria-label={item.title}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={event => {
        event.preventDefault()
        if (!consumed.current) {
          consumed.current = true
          cancel()
          onRemove()
        }
      }}
      onClick={() => {
        if (!consumed.current) onSelect()
        consumed.current = false
      }}
    >
      <VinylCover id={item.bvid} title={item.title} uploaderName={item.uploaderName} current={current} className="vinyl-shelf-cover" />
      <span className="vinyl-shelf-title" title={item.title}>
        {vinylTitle(item.title)}
      </span>
      <small>{item.uploaderName || '唱片'}</small>
    </button>
  )
}

function AlbumTracks({album, onBack, onPlay, records}: Readonly<{album: Collection; onBack: () => void; onPlay: (album: Collection) => void; records: readonly Collection[]}>) {
  const catalog = useCollectionCatalog(album, true, false)
  const rules = useVisibilityRules()
  const scope = album.bvid.startsWith('season:') ? album.bvid : videoScope(album.bvid)
  const original = catalog.detail?.tracks || []
  const managed = canManageVisibility(scope, records, original)
  const tracks = managed ? projectVisibility(original, scope, rules).visible : original
  const activeId = usePlayerStore(s => s.current?.id)
  function play(track: Track) {
    void usePlayerStore.getState().playFromList(tracks, track.id, {kind: album.bvid.startsWith('season:') ? 'season' : 'video', title: catalog.detail?.title || album.title, collectionRef: album.bvid, visibilityManaged: managed}, undefined, true)
    onPlay({...album, coverUrl: catalog.detail?.coverUrl || album.coverUrl, title: catalog.detail?.title || album.title})
  }
  return (
    <div className="vinyl-album-tracks">
      <button type="button" className="vinyl-back-inline" onClick={onBack}>
        ‹ 返回唱片架
      </button>
      <div className="vinyl-album-heading">
        <VinylCover id={album.bvid} title={catalog.detail?.title || album.title} uploaderName={album.uploaderName} className="vinyl-album-cover" />
        <div>
          <h2>{vinylTitle(catalog.detail?.title || album.title)}</h2>
          <small>
            {album.uploaderName} · {tracks.length} 首
          </small>
          <VideoAccessBadge access={catalog.detail?.access} />
        </div>
        <AlbumHeart album={album} />
      </div>
      {catalog.loading ? (
        <p className="vinyl-empty">正在读取唱片…</p>
      ) : catalog.error && !tracks.length ? (
        <p className="vinyl-error">{commandErrorMessage(catalog.error)}</p>
      ) : !tracks.length ? (
        <p className="vinyl-empty">暂无可播放曲目</p>
      ) : (
        <div className="vinyl-track-list">
          {tracks.map((track, index) => (
            <button type="button" key={track.id} className={track.id === activeId ? 'vinyl-current-track' : ''} onClick={() => play(track)}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{vinylTitle(track.displayTitle || track.title)}</strong>
              <small>{formatDuration(track.durationSeconds)}</small>
              <Play size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function VinylShelf({active, onClose, onPlay}: Readonly<{active: boolean; onClose: () => void; onPlay: (album: Collection) => void}>) {
  const {records, query: saved} = useShelf()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Collection>()
  const [removing, setRemoving] = useState<Collection>()
  const current = usePlayerStore(s => s.current)
  const result = useInfiniteQuery({
    queryKey: accountQueryKey('vinyl-search', query),
    initialPageParam: 1,
    queryFn: ({pageParam}) => searchBilibili(query, pageParam),
    getNextPageParam: last => (last.items.length && last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    enabled: Boolean(query && inDesktopShell),
    retry: retryOnceUnlessBiliPaused,
    staleTime: 60_000
  })
  const items = [...new Map(result.data?.pages.flatMap(page => page.items).map(item => [item.bvid, item]) || []).values()]
  const layer = useRef<HTMLElement>(null)
  useOverlayDismiss(layer, active, onClose)
  useLayoutEffect(() => {
    const element = layer.current
    if (!active || !element) return
    const restore = focusReturn(document.activeElement as HTMLElement | null)
    const onTab = (event: KeyboardEvent) => trapTab(event, element)
    document.addEventListener('keydown', onTab, true)
    element.querySelector<HTMLButtonElement>('header button')?.focus({preventScroll: true})
    return () => {
      document.removeEventListener('keydown', onTab, true)
      restore()
    }
  }, [active])
  return (
    <PageFrame ref={layer} className="vinyl-page mobile-page vinyl-shelf-page" data-mobile-page role="dialog" aria-modal="true" aria-label="唱片架" data-vinyl-swipe-block={selected || removing ? '' : undefined}>
      <header className="mobile-page-header">
        <button type="button" aria-label="返回" onClick={onClose}>
          <ChevronLeft size={24} />
        </button>
        <h2>唱片架</h2>
        <div />
      </header>
      <div className="mobile-page-content">
        {selected ? (
          <AlbumTracks album={selected} onBack={() => setSelected(undefined)} onPlay={onPlay} records={records} />
        ) : (
          <>
            <form
              className="vinyl-search-form"
              onSubmit={event => {
                event.preventDefault()
                setQuery(input.trim())
                ;(document.activeElement as HTMLElement | null)?.blur()
              }}
            >
              <button type="submit" className="vinyl-icon" aria-label="搜索唱片">
                <Search size={21} strokeWidth={1.5} />
              </button>
              <input
                type="search"
                placeholder="搜索唱片"
                aria-label="搜索唱片关键词"
                value={input}
                onChange={event => {
                  setInput(event.target.value)
                  if (!event.target.value.trim()) setQuery('')
                }}
                autoComplete="off"
              />
              {input && (
                <button
                  type="button"
                  className="vinyl-icon"
                  aria-label="清除搜索"
                  onClick={() => {
                    setInput('')
                    setQuery('')
                  }}
                >
                  <X size={19} />
                </button>
              )}
            </form>
            {query ? (
              <section aria-label="搜索结果" className="vinyl-search-results">
                {!inDesktopShell ? (
                  <p className="vinyl-empty">请在原生客户端搜索。</p>
                ) : result.isLoading ? (
                  <p className="vinyl-empty">正在寻找唱片…</p>
                ) : result.isError ? (
                  <p className="vinyl-error">{commandErrorMessage(result.error)}</p>
                ) : !items.length ? (
                  <p className="vinyl-empty">没有找到唱片</p>
                ) : (
                  items.map(item => {
                    const album = albumFromSearch(item)
                    return (
                      <div key={item.bvid} className="vinyl-search-result">
                        <button type="button" onClick={() => setSelected(album)} className="vinyl-result-main">
                          <VinylCover id={album.bvid} title={album.title} uploaderName={album.uploaderName} className="vinyl-result-cover" />
                          <span>
                            <strong title={album.title}>{vinylTitle(album.title)}</strong>
                            <small>
                              {album.uploaderName} · {formatDuration(item.durationSeconds)}
                            </small>
                          </span>
                        </button>
                        <AlbumHeart album={album} />
                      </div>
                    )
                  })
                )}
                {result.hasNextPage && (
                  <button type="button" className="vinyl-load-more" disabled={result.isFetchingNextPage} onClick={() => void result.fetchNextPage()}>
                    {result.isFetchingNextPage ? '正在加载…' : '加载更多'}
                  </button>
                )}
              </section>
            ) : (
              <section className="vinyl-shelf-grid" aria-label="收藏唱片">
                {saved.isLoading && <p className="vinyl-empty">正在打开唱片架…</p>}
                {saved.isError && (
                  <p className="vinyl-error" role="alert">
                    {commandErrorMessage(saved.error)}
                  </p>
                )}
                {!saved.isLoading && !saved.isError && !records.length && (
                  <div className="vinyl-empty">
                    <Disc size={42} strokeWidth={1} />
                    <p>唱片架空空的</p>
                    <small>搜索喜欢的唱片，点击爱心收藏。</small>
                  </div>
                )}
                {records.map(item => (
                  <ShelfRecord
                    key={item.bvid}
                    item={item}
                    current={Boolean(current && (current.source.bvid === item.bvid || (current.sourceTitleContext?.season && `season:${current.sourceTitleContext.season.uploaderId}:${current.sourceTitleContext.season.id}` === item.bvid)))}
                    onSelect={() => setSelected(item)}
                    onRemove={() => setRemoving(item)}
                  />
                ))}
              </section>
            )}
            {removing && <CollectionRemovalDialog item={removing} onClose={() => setRemoving(undefined)} />}
          </>
        )}
      </div>
    </PageFrame>
  )
}

function VinylSettings({onClose}: Readonly<{onClose: () => void}>) {
  const track = usePlayerStore(s => s.current)
  return (
    <MobilePage title="设置" onBack={onClose} className="vinyl-page vinyl-settings">
      <div className="vinyl-settings-card">
        <h3>播放</h3>
        {track && <PlaybackSettings track={track} kind="audio" onChanged={reloadCurrentAudioSource} />}
        <ResumeSettings />
        <LoudnessSettings />
      </div>
      <div className="vinyl-settings-card">
        <h3>存储</h3>
        <PlaybackCacheSettings embedded />
      </div>
      <div className="vinyl-settings-card">
        <h3>账号 · 可选</h3>
        <AccountControl expanded />
      </div>
      <p className="vinyl-settings-about">BLMusicx · 基于 BiliMusic 0.6.4 (MIT)</p>
    </MobilePage>
  )
}

/** Personal iOS shell. The original player, provider, queue, database and
 * account boundaries keep ownership; this is strictly the presentation layer. */
export function VinylApp() {
  const epoch = useSyncExternalStore(subscribeAccount, accountEpoch, accountEpoch)
  const [page, setPage] = useState<'shelf' | 'settings' | 'queue' | 'lyrics' | null>(null)
  const lyricTrack = usePlayerStore(s => s.current)
  const [matchingTrack, setMatchingTrack] = useState<Track>()
  const client = useQueryClient()
  const [selectedAlbum, setSelectedAlbum] = useState<Collection>()
  const foreground = useSyncExternalStore(subscribePageVisibility, pageVisible, pageVisible)
  const [swipePreview, setSwipePreview] = useState(false)
  const deckSide = page === 'shelf' ? 'shelf' : 'player'
  const deck = useVinylHorizontalDeck({
    side: deckSide,
    enabled: foreground && (page === null || page === 'shelf'),
    reveal: setSwipePreview,
    commit: side => setPage(side === 'shelf' ? 'shelf' : null)
  })
  useEffect(() => {
    void startPlaybackOnLaunch().catch(() => undefined)
    document.getElementById('app-bootstrap')?.remove()
  }, [])
  useEffect(connectMediaSession, [])
  useEffect(() => {
    if (page === 'lyrics' && (!matchingTrack || lyricTrack?.id !== matchingTrack.id)) {
      setPage(null)
      setMatchingTrack(undefined)
    }
  }, [page, matchingTrack, lyricTrack?.id])
  useVisibilityRules()
  return (
    <div className="vinyl-app">
      <div className="vinyl-deck" ref={deck.deck} data-swipe-cover data-vinyl-side={deckSide} {...deck.handlers}>
        <div className="vinyl-deck-track" ref={deck.track}>
          <div className="vinyl-deck-pane" aria-hidden={deckSide === 'shelf' || undefined} inert={deckSide === 'shelf'}>
            <VinylPlayer
              active={foreground && page === null && !swipePreview}
              selectedAlbum={selectedAlbum}
              onShelf={() => deck.navigate('shelf')}
              onSettings={() => setPage('settings')}
              onQueue={() => setPage('queue')}
              onMatch={() => {
                if (lyricTrack) {
                  setMatchingTrack(lyricTrack)
                  setPage('lyrics')
                }
              }}
            />
          </div>
          <div className="vinyl-deck-pane" aria-hidden={deckSide !== 'shelf' || undefined} inert={deckSide !== 'shelf'}>
            {(page === 'shelf' || swipePreview) && (
              <VinylShelf
                key={epoch}
                active={page === 'shelf'}
                onClose={() => deck.navigate('player')}
                onPlay={album => {
                  setSelectedAlbum(album)
                  deck.navigate('player')
                }}
              />
            )}
          </div>
        </div>
      </div>
      {page === 'lyrics' && matchingTrack && lyricTrack?.id === matchingTrack.id && (
        <TrackLyricsDialog
          key={`${epoch}:${matchingTrack.id}`}
          track={matchingTrack}
          onClose={() => {
            setPage(null)
            setMatchingTrack(undefined)
          }}
          onSaved={value => {
            client.setQueryData(accountQueryKey('vinyl-lyrics', matchingTrack.id), value)
            void client.invalidateQueries({queryKey: accountQueryKey('vinyl-lyrics', matchingTrack.id)})
          }}
        />
      )}
      {page === 'settings' && <VinylSettings onClose={() => setPage(null)} />}
      {page === 'queue' && (
        <MobilePage title="播放队列" className="vinyl-page vinyl-queue" onBack={() => setPage(null)}>
          <QueuePlaylistActions.Provider value={false}>
            <QueueList open visible sorting={false} locateHost={null} />
          </QueuePlaylistActions.Provider>
        </MobilePage>
      )}
    </div>
  )
}
