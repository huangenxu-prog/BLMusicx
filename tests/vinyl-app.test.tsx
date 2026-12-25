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
  return {Disc: Icon, Heart: Icon, Library: Icon, ListMusic: Icon, LoaderCircle: Icon, Pause: Icon, Play: Icon, Search: Icon, Settings: Icon, SkipBack: Icon, SkipForward: Icon, X: Icon}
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
import {vinylArmTip, vinylArmOnDisc, vinylArmAngle} from '../src/features/vinyl/VinylTonearm'
import {vinylRingFraction} from '../src/features/vinyl/VinylProgressRing'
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
    expect(screen.getByRole('heading', {name: '未播放'})).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', {name: '设置'}))
    expect(screen.getByRole('dialog', {name: '设置'})).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: '返回'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', {name: '播放队列'}).className).toContain('vinyl-pivot-queue')
    fireEvent.click(screen.getByRole('button', {name: '播放队列'}))
    expect(screen.getByText('队列列表')).toBeTruthy()
    expect(screen.getByRole('region', {name: '播放队列'})).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('加入歌单…')).toBeNull()
    fireEvent.click(screen.getByRole('button', {name: '显示歌词'}))
    expect(screen.queryByRole('region', {name: '播放队列'})).toBeNull()
  })
  it('suspends hidden visual progress and resumes at the real current time without repainting artwork', async () => {
    fixture.state.current = fixture.song
    fixture.state.status = 'playing'
    fixture.state.durationSeconds = 200
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const {container} = mount()
    await waitFor(() => expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('true'))
    expect(screen.queryByRole('button', {name: '收入唱片架'})).toBeNull()
    expect(screen.queryByRole('button', {name: '移出唱片架'})).toBeNull()
    expect(container.querySelector('.vinyl-record-label img, .vinyl-record-label.artwork')).toBeNull()
    expect(container.querySelector('.vinyl-record.vinyl-spinning .vinyl-record-label-title')?.textContent).toBe('夜色微光')
    expect(container.querySelector('.vinyl-record-label-creator')?.textContent).toBe('浅岛')
    const initialArtwork = fixture.artwork.mock.calls.length
    act(() => fixture.progress(3.25))
    expect(parseFloat((container.querySelector('.vinyl-record-surface') as HTMLElement).style.transform.replace('rotate(', ''))).toBeCloseTo(97.5, 0)
    expect(container.querySelector('.vinyl-progress-ring')?.getAttribute('data-progress-seconds')).toBe('3.25')
    expect(fixture.artwork.mock.calls.length).toBe(initialArtwork)
    fireEvent.click(screen.getByRole('button', {name: '唱片架'}))
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('false')
    act(() => fixture.progress(9.25))
    expect(parseFloat((container.querySelector('.vinyl-record-surface') as HTMLElement).style.transform.replace('rotate(', ''))).toBeCloseTo(97.5, 0)
    expect(container.querySelector('.vinyl-progress-ring')?.getAttribute('data-progress-seconds')).toBe('3.25')
    fireEvent.click(within(screen.getByRole('dialog', {name: '唱片架'})).getByRole('button', {name: '返回'}))
    expect(container.querySelector('.vinyl-progress-ring')?.getAttribute('data-progress-seconds')).toBe('9.25')
    expect(parseFloat((container.querySelector('.vinyl-record-surface') as HTMLElement).style.transform.replace('rotate(', ''))).toBeCloseTo(277.5, 0)
    hidden.mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('false')
    act(() => fixture.progress(12.25))
    expect(container.querySelector('.vinyl-progress-ring')?.getAttribute('data-progress-seconds')).toBe('9.25')
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    expect(container.querySelector('.vinyl-progress-ring')?.getAttribute('data-progress-seconds')).toBe('12.25')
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
  function pointerEvent(target: Element, type: string, x: number, y: number) {
    const event = new MouseEvent(type, {bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0})
    Object.defineProperties(event, {pointerId: {value: 1}, isPrimary: {value: true}, pointerType: {value: 'touch'}})
    fireEvent(target, event)
  }
  function armSetup(status: string, progress: number) {
    fixture.state.current = fixture.song
    fixture.state.status = status
    fixture.state.durationSeconds = 200
    fixture.state.progressSeconds = progress
    const {container} = mount()
    const svg = container.querySelector('.vinyl-tonearm') as SVGSVGElement
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({x: 0, y: 0, left: 0, top: 0, right: 428, bottom: 400, width: 428, height: 400, toJSON: () => ({})})
    const grip = container.querySelector('.vinyl-arm-grip')!
    return {container, grip}
  }
  it('parks the arm off the disc, moves the actual stylus with the finger and resumes without seeking', () => {
    const {container, grip} = armSetup('paused', 100)
    const arm = container.querySelector('.vinyl-arm-motion')!
    expect(arm.getAttribute('transform')).toContain('rotate(-14')
    const parked = vinylArmTip(-14),
      on = vinylArmTip(8)
    pointerEvent(grip, 'pointerdown', parked.x, parked.y)
    pointerEvent(grip, 'pointermove', on.x, on.y)
    expect(arm.getAttribute('data-dragging')).toBe('true')
    expect(arm.getAttribute('transform')).not.toContain('rotate(-14')
    expect(fixture.state.toggle).not.toHaveBeenCalled()
    pointerEvent(grip, 'pointerup', on.x, on.y)
    expect(fixture.state.toggle).toHaveBeenCalledTimes(1)
    expect(fixture.state.seek).not.toHaveBeenCalled()
    expect(fixture.state.next).not.toHaveBeenCalled()
  })
  it('lifting the arm pauses only on release; cancellation and on-disc reposition do not toggle', () => {
    const {grip} = armSetup('playing', 100)
    const current = vinylArmTip(12),
      off = vinylArmTip(-14),
      on = vinylArmTip(2)
    pointerEvent(grip, 'pointerdown', current.x, current.y)
    pointerEvent(grip, 'pointermove', off.x, off.y)
    pointerEvent(grip, 'pointercancel', off.x, off.y)
    expect(fixture.state.toggle).not.toHaveBeenCalled()
    pointerEvent(grip, 'pointerdown', current.x, current.y)
    pointerEvent(grip, 'pointermove', on.x, on.y)
    pointerEvent(grip, 'pointerup', on.x, on.y)
    expect(fixture.state.toggle).not.toHaveBeenCalled()
    pointerEvent(grip, 'pointerdown', current.x, current.y)
    pointerEvent(grip, 'pointermove', off.x, off.y)
    expect(fixture.state.toggle).not.toHaveBeenCalled()
    pointerEvent(grip, 'pointerup', off.x, off.y)
    expect(fixture.state.toggle).toHaveBeenCalledTimes(1)
    expect(fixture.state.seek).not.toHaveBeenCalled()
  })
  it('full screen record swipes navigate and queue remains independent', () => {
    const {container} = armSetup('playing', 100)
    expect(container.querySelector('.vinyl-transport-accessible')).not.toBeNull()
    expect(container.querySelector('.vinyl-main-meta')).toBeNull()
    expect(screen.getByRole('heading', {name: '夜色微光'})).toBeTruthy()
    expect(screen.queryByRole('button', {name: '播放模式'})).toBeNull()
    expect(container.querySelector('.vinyl-footer')).toBeNull()
    const record = container.querySelector('.vinyl-record')!
    pointerEvent(record, 'pointerdown', 200, 240)
    pointerEvent(record, 'pointermove', 201, 120)
    pointerEvent(record, 'pointerup', 201, 120)
    expect(fixture.state.next).toHaveBeenCalledTimes(1)
    pointerEvent(record, 'pointerdown', 200, 110)
    pointerEvent(record, 'pointermove', 201, 240)
    pointerEvent(record, 'pointerup', 201, 240)
    expect(fixture.state.previous).toHaveBeenCalledTimes(1)
    pointerEvent(record, 'pointerdown', 200, 200)
    pointerEvent(record, 'pointermove', 320, 190)
    pointerEvent(record, 'pointerup', 320, 190)
    expect(screen.getByRole('dialog', {name: '唱片架'})).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog', {name:'唱片架'})).getByRole('button', {name:'返回'}))
    pointerEvent(record, 'pointerdown', 200, 200)
    pointerEvent(record, 'pointermove', 182, 201)
    pointerEvent(record, 'pointerup', 182, 201)
    expect(fixture.state.next).toHaveBeenCalledTimes(1)
    expect(fixture.state.previous).toHaveBeenCalledTimes(1)
    expect(fixture.state.toggle).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', {name: '播放队列'}))
    expect(screen.getByRole('region', {name: '播放队列'})).toBeTruthy()
    const queue=screen.getByRole('region', {name: '播放队列'})
    pointerEvent(queue,'pointerdown',180,700)
    pointerEvent(queue,'pointermove',180,570)
    pointerEvent(queue,'pointerup',180,570)
    expect(fixture.state.next).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.querySelector('.vinyl-player')?.getAttribute('data-render-active')).toBe('true')
    expect(container.querySelector('.vinyl-lyrics')).toBeNull()
    expect(within(screen.getByRole('region', {name: '播放队列'})).getByRole('button', {name: '播放模式'})).toBeTruthy()
    act(() => fixture.progress(101))
    expect(container.querySelector('.vinyl-progress-ring')?.getAttribute('data-progress-seconds')).toBe('101')
    fireEvent.click(screen.getByRole('button', {name: '显示歌词'}))
    expect(container.querySelector('.vinyl-lyrics')).not.toBeNull()
    expect(screen.queryByRole('region', {name: '播放队列'})).toBeNull()
    expect(screen.queryByRole('button', {name: '播放模式'})).toBeNull()
  })
  it('uses the fixed record circumference as a separate seek surface and only commits on release', () => {
    const {container} = armSetup('playing', 50)
    const ring = container.querySelector('.vinyl-progress-ring') as SVGSVGElement
    vi.spyOn(ring, 'getBoundingClientRect').mockReturnValue({x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 400, width: 400, height: 400, toJSON: () => ({})})
    const handle = screen.getByRole('slider', {name: '唱片环形进度'})
    expect(vinylRingFraction(188, 27)).toBe(0)
    expect(vinylRingFraction(373, 212)).toBe(0.25)
    expect(vinylRingFraction(188, 397)).toBe(0.5)
    expect(vinylRingFraction(3, 212)).toBe(0.75)
    pointerEvent(handle, 'pointerdown', 373, 212)
    pointerEvent(handle, 'pointermove', 188, 397)
    expect(fixture.state.seek).not.toHaveBeenCalled()
    expect(ring.getAttribute('data-dragging')).toBe('true')
    pointerEvent(handle, 'pointerup', 3, 212)
    expect(fixture.state.seek).toHaveBeenCalledWith(150)
    expect(fixture.state.seek).toHaveBeenCalledTimes(1)
    expect(fixture.state.next).not.toHaveBeenCalled()
    expect(fixture.state.toggle).not.toHaveBeenCalled()
    pointerEvent(handle, 'pointerdown', 373, 212)
    pointerEvent(handle, 'pointermove', 188, 397)
    pointerEvent(handle, 'pointercancel', 188, 397)
    expect(fixture.state.seek).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.vinyl-progress')).toBeNull()
  })
  it('lower surface four directions navigate and change tracks; tapping still matches lyrics', () => {
    fixture.state.current = fixture.song
    fixture.state.status = 'playing'
    fixture.state.durationSeconds = 200
    const {container} = mount()
    expect(container.querySelectorAll('.vinyl-header-action')).toHaveLength(2)
    let lyrics = screen.getByRole('button', {name: '匹配歌词'})
    pointerEvent(lyrics, 'pointerdown', 110, 500)
    pointerEvent(lyrics, 'pointermove', 250, 501)
    pointerEvent(lyrics, 'pointerup', 250, 501)
    expect(screen.getByRole('dialog', {name: '唱片架'})).toBeTruthy()
    expect(screen.queryByRole('dialog', {name: '匹配歌词'})).toBeNull()
    fireEvent.click(within(screen.getByRole('dialog', {name: '唱片架'})).getByRole('button', {name: '返回'}))
    lyrics = screen.getByRole('button', {name: '匹配歌词'})
    pointerEvent(lyrics, 'pointerdown', 250, 500)
    pointerEvent(lyrics, 'pointermove', 110, 501)
    pointerEvent(lyrics, 'pointerup', 110, 501)
    expect(screen.getByRole('dialog', {name: '设置'})).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog', {name: '设置'})).getByRole('button', {name: '返回'}))
    lyrics = screen.getByRole('button', {name: '匹配歌词'})
    pointerEvent(lyrics, 'pointerdown', 150, 500)
    pointerEvent(lyrics, 'pointermove', 153, 610)
    pointerEvent(lyrics, 'pointerup', 153, 610)
    expect(screen.queryByRole('dialog')).toBeNull()
    pointerEvent(lyrics, 'pointerdown', 150, 610)
    pointerEvent(lyrics, 'pointermove', 153, 500)
    expect((container.querySelector('.vinyl-player') as HTMLElement).style.getPropertyValue('--vinyl-swipe-y')).toBe('-100px')
    pointerEvent(lyrics, 'pointerup', 153, 500)
    pointerEvent(lyrics, 'pointerdown', 150, 500)
    pointerEvent(lyrics, 'pointerup', 150, 500)
    fireEvent.click(lyrics)
    expect(screen.getByRole('dialog', {name: '匹配歌词'})).toBeTruthy()
    expect(fixture.state.next).toHaveBeenCalledTimes(1)
    expect(fixture.state.previous).toHaveBeenCalledTimes(1)
    expect(fixture.state.toggle).not.toHaveBeenCalled()
  })
  it('real touch sequence supersedes implicit pointer capture without double commits', () => {
    const {container} = armSetup('playing', 100)
    const record = container.querySelector('.vinyl-lyrics')!
    const child = container.querySelector('.vinyl-lyrics-content')!
    function touch(target: Element, type: string, x: number, y: number) {
      const point = {identifier: 7, clientX: x, clientY: y, target}
      const end = type === 'touchend' || type === 'touchcancel'
      const event = new Event(type, {bubbles: true, cancelable: true})
      Object.defineProperties(event, {touches: {value: end ? [] : [point]}, changedTouches: {value: [point]}})
      // Dispatch the actual-shaped touch event once.
      fireEvent(target, event)
    }
    pointerEvent(child, 'pointerdown', 200, 260)
    touch(child, 'touchstart', 200, 260)
    pointerEvent(child, 'lostpointercapture', 200, 250)
    pointerEvent(child, 'pointercancel', 200, 250)
    touch(child, 'touchmove', 203, 130)
    pointerEvent(record, 'pointerup', 203, 130)
    touch(child, 'touchend', 203, 130)
    expect(fixture.state.next).toHaveBeenCalledTimes(1)
    expect(fixture.state.previous).not.toHaveBeenCalled()
    const lyric = screen.getByRole('button', {name: '匹配歌词'})
    const textChild = lyric.querySelector('span')!
    pointerEvent(textChild, 'pointerdown', 100, 600)
    touch(textChild, 'touchstart', 100, 600)
    pointerEvent(textChild, 'pointercancel', 110, 600)
    touch(textChild, 'touchmove', 240, 601)
    touch(textChild, 'touchend', 240, 601)
    expect(screen.getByRole('dialog', {name: '唱片架'})).toBeTruthy()
    expect(screen.queryByRole('dialog', {name: '匹配歌词'})).toBeNull()
    fireEvent.click(within(screen.getByRole('dialog', {name: '唱片架'})).getByRole('button', {name: '返回'}))
    touch(lyric, 'touchstart', 250, 600)
    touch(lyric, 'touchmove', 100, 603)
    touch(lyric, 'touchend', 100, 603)
    expect(screen.getByRole('dialog', {name: '设置'})).toBeTruthy()
  })
  it('stylus geometry distinguishes parked from playable grooves', () => {
    expect(vinylArmOnDisc(vinylArmAngle(0, false))).toBe(false)
    expect(vinylArmOnDisc(vinylArmAngle(0, true))).toBe(true)
    expect(vinylArmOnDisc(vinylArmAngle(1, true))).toBe(true)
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
    expect(record.querySelector('.vinyl-shelf-title')?.textContent).toBe('浅岛 · 精选集')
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
