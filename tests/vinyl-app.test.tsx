// @vitest-environment jsdom
import React from 'react'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import type {Collection} from '../src/services/collections'

const fixture = vi.hoisted(() => {
  const album = {bvid: 'BVTEST000001', folderId: '', title: '浅岛【母带精选集】150首分P循环，首首好听', coverUrl: '', uploaderName: '浅岛'}
  const song = {id: 'bilibili:BVTEST000001:1', title: '夜色微光', displayTitle: '夜色微光', source: {provider: 'bilibili', bvid: album.bvid, cid: 1, page: 1, uploaderName: '浅岛'}, durationSeconds: 200, liked: false}
  const second = {...song, id: 'bilibili:BVTEST000001:2', title: '城市漫游', displayTitle: '城市漫游', source: {...song.source, cid: 2, page: 2}}
  const saved: Collection[] = []
  const lyrics = new Map<string, unknown>()
  const listeners = new Set<() => void>()
  const state = {current: null as typeof song | null, status: 'idle', progressSeconds: 0, durationSeconds: 0, error: null, queueSource: undefined, playFromList: vi.fn().mockResolvedValue(undefined), toggle: vi.fn(), previous: vi.fn(), next: vi.fn(), seek: vi.fn()}
  return {
    album,
    song,
    second,
    saved,
    lyrics,
    state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    progress: (seconds: number) => {
      state.progressSeconds = seconds
      listeners.forEach(listener => listener())
    },
    artwork: vi.fn(),
    start: vi.fn(),
    search: vi.fn(async () => ({items: [{...album, durationSeconds: 400, uploaderId: 1, playCount: 0, description: ''}], page: 1, pageSize: 20, total: 1})),
    change: vi.fn(async (action: string, id: string, _name: string, item?: Collection) => {
      if (action === 'save' && item) saved.push(item)
      if (action === 'remove') {
        const index = saved.findIndex(i => i.bvid === id)
        if (index >= 0) saved.splice(index, 1)
      }
    })
  }
})
vi.mock('../src/features/player/playerStore', () => ({
  usePlayerStore: Object.assign((selector: (state: typeof fixture.state) => unknown) => selector(fixture.state), {getState: () => fixture.state, subscribe: fixture.subscribe}),
  logicalPlaybackIdentity: () => 'offline-fixture',
  startPlaybackOnLaunch: fixture.start.mockResolvedValue(undefined),
  reloadCurrentAudioSource: vi.fn()
}))
vi.mock('../src/features/player/mediaSession', () => ({connectMediaSession: () => () => undefined}))
vi.mock('../src/features/player/PlayerProgress', () => ({PlaybackProgressBar: ({position}: {position: number}) => <div>进度 {position}</div>}))
vi.mock('../src/features/player/PlaybackModeButton', () => ({PlaybackModeButton: () => <button>播放模式</button>}))
vi.mock('../src/features/lyrics/TrackLyricsDialog', () => ({
  TrackLyricsDialog: ({track, onSaved, onClose}: {track: {id: string; title: string}; onSaved: (data: unknown) => void; onClose: () => void}) => (
    <section role="dialog" aria-label="匹配歌词">
      <span>{track.title}</span>
      <button
        onClick={() => {
          const value = {trackId: track.id, provider: 'local', providerLyricId: '1', rawText: '[00:01.00]离线测试句', parsedJson: JSON.stringify([{timeMs: 1000, text: '离线测试句'}]), biasMs: 0, biasSource: 'none', selectedManually: true}
          fixture.lyrics.set(track.id, value)
          onSaved(value)
          onClose()
        }}
      >
        保存匹配
      </button>
    </section>
  )
}))
vi.mock('../src/features/vinyl/useVinylChapterLyrics', () => ({useVinylChapterLyrics: () => ({isChapter: false, compilation: false, matching: false})}))
vi.mock('../src/features/player/QueueList', async () => {
  const {QueuePlaylistActions} = await import('../src/features/player/queuePresentation')
  return {QueueList: () => <div>队列列表{React.useContext(QueuePlaylistActions) && <button>加入歌单…</button>}</div>}
})
vi.mock('../src/features/player/PlaybackError', () => ({PlaybackErrorText: () => null}))
vi.mock('../src/features/account/AccountControl', () => ({AccountControl: () => <div>账号</div>}))
vi.mock('../src/features/lyrics/PlaybackSettings', () => ({PlaybackSettings: () => <div>音质</div>}))
vi.mock('../src/features/settings/ResumeSettings', () => ({ResumeSettings: () => <div>续播</div>}))
vi.mock('../src/features/settings/LoudnessSettings', () => ({LoudnessSettings: () => <div>响度</div>}))
vi.mock('../src/features/settings/PlaybackCacheSettings', () => ({PlaybackCacheSettings: () => <div>缓存</div>}))
vi.mock('../src/services/contentVisibility', () => ({useVisibilityRules: () => []}))
vi.mock('../src/services/desktopApi', () => ({inDesktopShell: true, getStoredLyrics: async (id: string) => fixture.lyrics.get(id) ?? null, searchBilibili: fixture.search, commandErrorMessage: (e: unknown) => String(e)}))
vi.mock('../src/services/collections', () => ({listCollections: async () => ({items: [...fixture.saved], folders: []}), changeCollection: fixture.change}))
vi.mock('../src/features/collections/useCollectionCatalog', () => ({useCollectionCatalog: () => ({loading: false, error: null, detail: {title: fixture.album.title, coverUrl: '', tracks: [fixture.song, fixture.second]}})}))
vi.mock('../src/features/collections/CollectionRemovalDialog', () => ({
  CollectionRemovalDialog: ({item, onClose}: {item: Collection; onClose: () => void}) => (
    <button
      onClick={async () => {
        await fixture.change('remove', item.bvid, '')
        onClose()
      }}
    >
      确认移除
    </button>
  )
}))
vi.mock('../src/shared/Artwork', () => ({
  Artwork: ({className}: {className: string}) => {
    fixture.artwork()
    return <span className={className} />
  }
}))
vi.mock('../src/shared/icons', () => {
  const Icon = () => <svg aria-hidden="true" />
  return {ChevronLeft: Icon, Disc: Icon, Heart: Icon, Library: Icon, ListMusic: Icon, LoaderCircle: Icon, Pause: Icon, Play: Icon, Search: Icon, Settings: Icon, SkipBack: Icon, SkipForward: Icon, X: Icon}
})
vi.mock('../src/shared/VideoAccessBadge', () => ({VideoAccessBadge: () => null}))
vi.mock('../src/shared/MobilePage', () => ({
  MobilePage: ({title, onBack, children, className}: React.PropsWithChildren<{title: string; onBack: () => void; className: string}>) => (
    <section className={className} role="dialog" aria-label={title}>
      <button onClick={onBack}>返回</button>
      {children}
    </section>
  )
}))
import {VinylApp} from '../src/features/vinyl/VinylApp'
import {vinylDeckOffset, vinylDeckRelease} from '../src/features/vinyl/useVinylHorizontalDeck'
afterEach(() => {
  cleanup()
  fixture.saved.length = 0
  fixture.lyrics.clear()
  fixture.state.current = null
  fixture.state.status = 'idle'
  fixture.state.durationSeconds = 0
  fixture.state.progressSeconds = 0
  vi.restoreAllMocks()
  vi.clearAllMocks()
})
function mount() {
  return render(
    <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
      <VinylApp />
    </QueryClientProvider>
  )
}

describe('BLMusicx personal shelf flow in the actual UI component (offline fixture)', () => {
  it('starts at the player and exposes only shelf and settings navigation', async () => {
    mount()
    expect(screen.getByText('正在播放')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', {name: '设置'}))
    expect(screen.getByRole('dialog', {name: '设置'})).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: '返回'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', {name: '播放队列'}))
    expect(screen.getByText('队列列表')).toBeTruthy()
    expect(screen.queryByText('加入歌单…')).toBeNull()
  })
  it('suspends hidden visual progress and resumes at the real current time without repainting artwork', async () => {
    fixture.state.current = fixture.song
    fixture.state.status = 'playing'
    fixture.state.durationSeconds = 200
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const {container} = mount()
    await waitFor(() => expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('true'))
    await waitFor(() => expect((screen.getByRole('button', {name: '收入唱片架'}) as HTMLButtonElement).disabled).toBe(false))
    expect(container.querySelector('.vinyl-record-label img, .vinyl-record-label.artwork')).toBeNull()
    expect(container.querySelector('.vinyl-record.vinyl-spinning .vinyl-record-label-title')?.textContent).toBe('夜色微光')
    expect(container.querySelector('.vinyl-record-label-creator')?.textContent).toBe('浅岛')
    const initialArtwork = fixture.artwork.mock.calls.length
    act(() => fixture.progress(3.25))
    expect(screen.getByText('进度 3.25')).toBeTruthy()
    expect(fixture.artwork.mock.calls.length).toBe(initialArtwork)
    fireEvent.click(screen.getByRole('button', {name: '唱片架'}))
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('false')
    act(() => fixture.progress(9.25))
    expect(screen.getByText('进度 3.25')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog', {name: '唱片架'})).getByRole('button', {name: '返回'}))
    expect(screen.getByText('进度 9.25')).toBeTruthy()
    hidden.mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('false')
    act(() => fixture.progress(12.25))
    expect(screen.getByText('进度 9.25')).toBeTruthy()
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByText('进度 12.25')).toBeTruthy()
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('true')
    expect(fixture.state.toggle).not.toHaveBeenCalled()
  })
  it('opens the existing lyric matcher from the lyrics and immediately updates the current track', async () => {
    fixture.state.current = fixture.song
    fixture.state.status = 'playing'
    fixture.state.durationSeconds = 200
    const {container} = mount()
    fireEvent.click(screen.getByRole('button', {name: '匹配歌词'}))
    expect(screen.getByRole('dialog', {name: '匹配歌词'})).toBeTruthy()
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('false')
    fireEvent.click(screen.getByRole('button', {name: '保存匹配'}))
    await waitFor(() => expect(screen.getByText('离线测试句')).toBeTruthy())
    expect(screen.getByRole('button', {name: '更换歌词'})).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('true')
  })
  it('searches, shelves the exact album, clears search and chooses its second track', async () => {
    mount()
    fireEvent.click(screen.getByRole('button', {name: '唱片架'}))
    const shelf = screen.getByRole('dialog', {name: '唱片架'})
    const input = within(shelf).getByRole('searchbox')
    fireEvent.change(input, {target: {value: '浅岛'}})
    fireEvent.click(within(shelf).getByRole('button', {name: '搜索唱片'}))
    await waitFor(() => expect(fixture.search).toHaveBeenCalledWith('浅岛', 1))
    const heart = await within(shelf).findByRole('button', {name: '收入唱片架'})
    fireEvent.click(heart)
    await waitFor(() => expect(fixture.change).toHaveBeenCalledWith('save', fixture.album.bvid, '', fixture.album))
    await within(shelf).findByRole('button', {name: '移出唱片架'})
    fireEvent.click(within(shelf).getByRole('button', {name: '清除搜索'}))
    const record = await within(shelf).findByRole('button', {name: fixture.album.title})
    expect(record.querySelector('.vinyl-shelf-title')?.textContent?.trim()).toBe('浅岛 · 精选集')
    expect(record.querySelector('img')).toBeNull()
    expect(record.querySelector('.vinyl-designed-cover svg')).not.toBeNull()
    expect(record.querySelector('.vinyl-designed-cover')?.getAttribute('data-sleeve')).toMatch(/^\d-\d$/)
    fireEvent.click(record)
    const second = within(shelf).getByRole('button', {name: /城市漫游/})
    fireEvent.click(second)
    expect(fixture.state.playFromList).toHaveBeenCalledWith([fixture.song, fixture.second], fixture.second.id, expect.objectContaining({kind: 'video', collectionRef: fixture.album.bvid}), undefined, true)
    expect(screen.queryByRole('dialog', {name: '唱片架'})).toBeNull()
  })
})

describe('finger-follow player/shelf navigation', () => {
  function pointerEvent(target: Element, type: string, x: number, y: number) {
    const event = new MouseEvent(type, {button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true})
    Object.defineProperties(event, {pointerId: {value: 1}, pointerType: {value: 'touch'}, isPrimary: {value: true}})
    fireEvent(target, event)
  }
  function deckFixture() {
    const {container} = mount()
    const deck = container.querySelector<HTMLDivElement>('.vinyl-deck')!
    const rail = deck.querySelector<HTMLDivElement>('.vinyl-deck-track')!
    const stage = deck.querySelector<HTMLElement>('.vinyl-stage')!
    vi.spyOn(deck, 'getBoundingClientRect').mockReturnValue({width: 390, height: 844, x: 0, y: 0, top: 0, left: 0, right: 390, bottom: 844, toJSON: () => ({})})
    return {container, deck, rail, stage}
  }
  it('clamps the rail to the two pages and uses distance or a purposeful flick on release', () => {
    expect(vinylDeckOffset('player', -91, 390)).toBe(-91)
    expect(vinylDeckOffset('shelf', 91, 390)).toBe(-299)
    expect(vinylDeckOffset('player', -900, 390)).toBe(-390)
    expect(vinylDeckOffset('shelf', 900, 390)).toBe(0)
    expect(vinylDeckRelease('player', -42, 300, 390)).toBe('player')
    expect(vinylDeckRelease('player', -90, 300, 390)).toBe('shelf')
    expect(vinylDeckRelease('shelf', 40, 50, 390)).toBe('player')
    expect(vinylDeckRelease('shelf', -140, 100, 390)).toBe('shelf')
  })
  it('reveals the shelf as the finger moves, freezes player visuals, and swipes both ways', () => {
    const {container, deck, rail, stage} = deckFixture()
    pointerEvent(stage, 'pointerdown', 330, 300)
    pointerEvent(stage, 'pointermove', 280, 301)
    expect(rail.style.transform).toBe('translate3d(-50px,0,0)')
    expect(container.querySelector('.vinyl-shelf-page')).not.toBeNull()
    expect(screen.queryByRole('dialog', {name: '唱片架'})).toBeNull()
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('false')
    pointerEvent(deck, 'pointermove', 170, 300)
    expect(rail.style.transform).toBe('translate3d(-160px,0,0)')
    pointerEvent(deck, 'pointerup', 170, 300)
    const shelf = screen.getByRole('dialog', {name: '唱片架'})
    expect(deck.dataset.vinylSide).toBe('shelf')
    expect(rail.style.transform).toBe('')
    pointerEvent(shelf, 'pointerdown', 40, 300)
    pointerEvent(shelf, 'pointermove', 160, 300)
    expect(rail.style.transform).toBe('translate3d(-270px,0,0)')
    pointerEvent(shelf, 'pointerup', 160, 300)
    expect(deck.dataset.vinylSide).toBe('player')
    expect(screen.queryByRole('dialog', {name: '唱片架'})).toBeNull()
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('true')
  })
  it('returns to the same page after a short or cancelled drag; vertical and progress gestures stay local', () => {
    const {container, deck, rail, stage} = deckFixture()
    pointerEvent(stage, 'pointerdown', 300, 280)
    pointerEvent(stage, 'pointermove', 284, 281)
    expect(rail.style.transform).toBe('translate3d(-16px,0,0)')
    pointerEvent(stage, 'pointerup', 284, 281)
    expect(deck.dataset.vinylSide).toBe('player')
    expect(rail.style.transform).toBe('')
    expect(container.querySelector('.vinyl-shelf-page')).toBeNull()
    pointerEvent(stage, 'pointerdown', 300, 280)
    pointerEvent(stage, 'pointermove', 140, 281)
    pointerEvent(stage, 'pointercancel', 140, 281)
    expect(deck.dataset.vinylSide).toBe('player')
    pointerEvent(stage, 'pointerdown', 300, 280)
    pointerEvent(stage, 'pointermove', 290, 380)
    expect(rail.style.transform).toBe('')
    pointerEvent(stage, 'pointerup', 290, 380)
    const seek = deck.querySelector('.vinyl-progress')!
    pointerEvent(seek, 'pointerdown', 300, 280)
    pointerEvent(seek, 'pointermove', 150, 280)
    pointerEvent(seek, 'pointerup', 150, 280)
    expect(deck.dataset.vinylSide).toBe('player')
    expect(rail.style.transform).toBe('')
    fireEvent.click(screen.getByRole('button', {name: '设置'}))
    pointerEvent(stage, 'pointerdown', 300, 280)
    pointerEvent(stage, 'pointermove', 100, 280)
    pointerEvent(stage, 'pointerup', 100, 280)
    expect(screen.getByRole('dialog', {name: '设置'})).toBeTruthy()
    expect(rail.style.transform).toBe('')
  })
  it('does not select a shelf record after a rejected swipe; normal selection and nested album details are preserved', async () => {
    fixture.saved.push(fixture.album)
    const {deck, rail} = deckFixture()
    fireEvent.click(screen.getByRole('button', {name: '唱片架'}))
    const shelf = screen.getByRole('dialog', {name: '唱片架'})
    const record = await within(shelf).findByRole('button', {name: fixture.album.title})
    pointerEvent(record, 'pointerdown', 120, 300)
    pointerEvent(record, 'pointermove', 137, 300)
    expect(rail.style.transform).toBe('translate3d(-373px,0,0)')
    pointerEvent(record, 'pointerup', 137, 300)
    fireEvent.click(record, {detail: 1})
    expect(within(shelf).queryByText('‹ 返回唱片架')).toBeNull()
    pointerEvent(record, 'pointerdown', 120, 300)
    pointerEvent(record, 'pointerup', 120, 300)
    fireEvent.click(record, {detail: 1})
    const details = shelf.querySelector('.vinyl-album-tracks')!
    expect(details).toBeTruthy()
    pointerEvent(details, 'pointerdown', 30, 300)
    pointerEvent(details, 'pointermove', 190, 300)
    pointerEvent(details, 'pointerup', 190, 300)
    expect(deck.dataset.vinylSide).toBe('shelf')
    expect(rail.style.transform).toBe('')
    expect(within(shelf).getByText('‹ 返回唱片架')).toBeTruthy()
    fireEvent.click(within(shelf).getByText('‹ 返回唱片架'))
    const search = within(shelf).getByRole('searchbox')
    pointerEvent(search, 'pointerdown', 30, 300)
    pointerEvent(search, 'pointermove', 190, 300)
    pointerEvent(search, 'pointerup', 190, 300)
    expect(deck.dataset.vinylSide).toBe('shelf')
  })
})
