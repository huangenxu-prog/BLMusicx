import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {webkit} from 'playwright'

// Real browser rendering and DOM delivery with an offline synthetic native clock.
// Uses Playwright WebKit, not a physical iPhone or a live music provider.
test('WebKit vinyl touch, parked needle and playback-driven rotation', {skip: !process.env.BLMUSICX_WEBKIT}, async () => {
  const result = await build({
    stdin: {resolveDir: process.cwd(), loader: 'tsx', contents: `
import React from 'react';import {createRoot} from 'react-dom/client';
import {VinylTonearm} from './src/features/vinyl/VinylTonearm';
import {useVinylPlayerSwipe} from './src/features/vinyl/useVinylPlayerSwipe';
import {useVinylRotation} from './src/features/vinyl/useVinylRotation';
import {VinylProgressRing} from './src/features/vinyl/VinylProgressRing';
function Harness(){const rotation=useVinylRotation(true);const [match,setMatch]=React.useState(0);
const swipe=useVinylPlayerSwipe(true,'song',()=>window.gestures.push('shelf'),()=>window.gestures.push('settings'));
return <div className="vinyl-app"><main className="vinyl-player" data-render-active="true" data-swipe-cover {...swipe.handlers}><header className="vinyl-header"><h1>测试唱片</h1></header><div className="vinyl-stage" data-swipe-cover><div className="vinyl-record vinyl-spinning"><div ref={rotation} className="vinyl-record-surface"><span className="vinyl-record-label"><span className="vinyl-record-label-title">测试歌曲</span></span><i className="vinyl-record-spindle"/></div></div><VinylProgressRing active={true}/><VinylTonearm active={true}/><button className="vinyl-pivot-queue" onClick={()=>window.gestures.push('queue')}/></div><button className="vinyl-lyrics" data-swipe-cover onClick={()=>{setMatch(match+1);window.gestures.push('match')}}><span className="vinyl-lyrics-content"><span>测试歌词</span></span></button></main></div>}
window.gestures=[];createRoot(document.getElementById('root')).render(<Harness/>)
`},
    bundle: true, write: false, jsx: 'automatic', platform: 'browser',
    plugins: [{name: 'offline-native-clock', setup(builder) {
      builder.onResolve({filter: /playerStore$/}, () => ({path: 'store', namespace: 'mock'}))
      builder.onResolve({filter: /playbackSession$/}, () => ({path: 'session', namespace: 'mock'}))
      builder.onLoad({filter: /.*/, namespace: 'mock'}, ({path}) => ({resolveDir: process.cwd(), contents: path === 'session' ? 'export const currentPlaybackSessionKey=()=>"session"' : `
import {useSyncExternalStore} from 'react';
let state={current:{id:'song'},status:'paused',durationSeconds:180,progressSeconds:0,next:()=>window.gestures.push('next'),previous:()=>window.gestures.push('previous'),toggle:()=>window.gestures.push('toggle'),seek:()=>window.gestures.push('seek')};let subs=new Set();const subscribe=f=>{subs.add(f);return ()=>subs.delete(f)};window.setPlayback=(v)=>{state={...state,...v};subs.forEach(f=>f())};export const usePlayerStore=Object.assign(s=>useSyncExternalStore(subscribe,()=>s(state)),{getState:()=>state,subscribe})`}))
    }}]
  })
  const css = await readFile('src/features/vinyl/vinyl.css', 'utf8')
  const browser = await webkit.launch()
  try {
    const page = await browser.newPage({viewport: {width: 393, height: 852}, hasTouch: true, isMobile: true, reducedMotion: 'reduce'})
    await page.setContent('<html data-layout="mobile" data-platform="ios"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0} @media(prefers-reduced-motion:reduce){*{transition-duration:.01ms!important}}'+css+'</style><div id="root"></div></html>')
    await page.addScriptTag({content: result.outputFiles[0].text})
    await page.waitForSelector('.vinyl-arm-motion')
    const geometry = await page.locator('.vinyl-tonearm').evaluate(svg => {
      const box = svg.getBoundingClientRect()
      const path = svg.querySelector('.vinyl-arm-motion path').getBoundingClientRect()
      const grip = svg.querySelector('.vinyl-arm-grip').getBoundingClientRect()
      return {viewBox:svg.viewBox.baseVal.width, viewportRight:box.right, pathRight:path.right, gripRight:grip.right, screen:innerWidth}
    })
    assert.equal(geometry.viewBox, 428)
    assert.ok(geometry.pathRight < geometry.viewportRight - 3, JSON.stringify(geometry))
    assert.ok(geometry.gripRight < geometry.viewportRight, JSON.stringify(geometry))
    assert.ok(geometry.pathRight < geometry.screen, JSON.stringify(geometry))
    const swipe = async (selector,dx,dy,edge) => page.locator(selector).evaluate((el, [dx,dy,edge]) => {
      const b=el.getBoundingClientRect(),x=edge==='left'?b.left+7:edge==='right'?b.right-7:b.left+b.width/2-dx/2,y=b.top+b.height/2-dy/2
      const target=document.elementFromPoint(x,y)
      if (!target) throw Error(JSON.stringify({selector:el.className,x,y,rect:{left:b.left,top:b.top,width:b.width,height:b.height},window:[innerWidth,innerHeight],transform:getComputedStyle(el).transform}))
      const mk=(px,py)=>({identifier:42,target,clientX:px,clientY:py})
      const fire=(type,px,py,ended=false)=>{const touch=mk(px,py);const e=new Event(type,{bubbles:true,cancelable:true,composed:true});Object.defineProperties(e,{touches:{value:ended?[]:[touch]},changedTouches:{value:[touch]},targetTouches:{value:ended?[]:[touch]}});return target.dispatchEvent(e)}
      fire('touchstart',x,y)
      const movePrevented=!fire('touchmove',x+dx/2,y+dy/2)
      const root=el.closest('.vinyl-player')??el; const follow=root.style.getPropertyValue(Math.abs(dx)>Math.abs(dy)?'--vinyl-swipe-x':'--vinyl-swipe-y')
      const a=new DOMMatrix(getComputedStyle(root.querySelector('.vinyl-header')).transform),b2=new DOMMatrix(getComputedStyle(root.querySelector('.vinyl-stage')).transform);const motion=Math.abs(dx)>Math.abs(dy)?a.m41:a.m42;const stageMotion=Math.abs(dx)>Math.abs(dy)?b2.m41:b2.m42
      const endPrevented=!fire('touchend',x+dx,y+dy,true)
      return {movePrevented,endPrevented,follow,motion,stageMotion,target:target.className?.baseVal??target.className}
    }, [dx,dy,edge])
    const lowerBox=await page.locator('.vinyl-lyrics').boundingBox()
    assert.ok(lowerBox.x <= 1 && lowerBox.width >= 391, JSON.stringify(lowerBox))
    for(const [selector,dx,dy,edge] of [['.vinyl-record',0,-90],['.vinyl-lyrics',0,90,'right'],['.vinyl-header',90,0,'left'],['.vinyl-lyrics',-90,0,'right']]) {
      const result = await swipe(selector,dx,dy,edge)
      assert.ok(result.movePrevented && result.endPrevented && result.follow, JSON.stringify(result))
      assert.equal(result.motion, (Math.abs(dx)>Math.abs(dy)?dx:dy)/2, JSON.stringify(result))
      assert.equal(result.stageMotion,result.motion,JSON.stringify(result))
      await page.waitForTimeout(180)
    }
    // Explicit controls retain ownership, even with a full-screen listener.
    const excluded=await page.locator('.vinyl-arm-grip').evaluate(el=>{const e=new Event('touchstart',{bubbles:true,cancelable:true});const t={identifier:66,target:el,clientX:350,clientY:360};Object.defineProperties(e,{touches:{value:[t]},changedTouches:{value:[t]}});el.dispatchEvent(e);const m=new Event('touchmove',{bubbles:true,cancelable:true});Object.defineProperties(m,{touches:{value:[{...t,clientX:260}]},changedTouches:{value:[{...t,clientX:260}]}});return el.dispatchEvent(m)})
    assert.equal(excluded,true)
    assert.deepEqual(await page.evaluate(()=>window.gestures), ['next','previous','shelf','settings'])
    const l=await page.locator('.vinyl-lyrics').boundingBox()
    await page.touchscreen.tap(l.x+l.width/2,l.y+l.height/2)
    assert.deepEqual(await page.evaluate(()=>window.gestures), ['next','previous','shelf','settings','match'])
    // Native clock advancement must change the actual WebKit transform even
    // with system reduced motion, not merely toggle a React class.
    await page.evaluate(()=>window.setPlayback({status:'playing',progressSeconds:12}))
    await page.waitForTimeout(550)
    const before=await page.locator('.vinyl-record-surface').evaluate(el=>getComputedStyle(el).transform)
    await page.evaluate(()=>window.setPlayback({progressSeconds:12.5}))
    await page.waitForTimeout(550)
    const after=await page.locator('.vinyl-record-surface').evaluate(el=>getComputedStyle(el).transform)
    console.log('Rotation diagnostic',before,after,await page.locator('.vinyl-record-surface').evaluate(el=>({style:el.getAttribute('style'),trans:getComputedStyle(el).transition,hidden:document.hidden,animation:getComputedStyle(el).animation})))
    assert.notEqual(after,before)
    assert.ok(parseFloat((await page.locator('.vinyl-record-surface').evaluate(el=>el.style.transform)).replace('rotate(','')) >= 375)
    await page.evaluate(()=>window.setPlayback({status:'paused'}))
    await page.waitForTimeout(550)
    const paused=await page.locator('.vinyl-record-surface').evaluate(el=>getComputedStyle(el).transform)
    await page.waitForTimeout(250)
    assert.equal(await page.locator('.vinyl-record-surface').evaluate(el=>getComputedStyle(el).transform),paused)
    console.log('WebKit geometry',JSON.stringify(geometry),'transform',before,'->',after,'native touch swipes',await page.evaluate(()=>window.gestures))
    if(process.env.BLMUSICX_WEBKIT_SCREENSHOT) await page.screenshot({path:process.env.BLMUSICX_WEBKIT_SCREENSHOT})
  } finally {await browser.close()}
})
