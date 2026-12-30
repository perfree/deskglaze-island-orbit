import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const manifest = readFileSync('plugin.ini','utf8')
const code = readFileSync('main.js','utf8')
function provider(lang,settings={}) {
  const events = {}
  let frame, focused
  const desk = {lang,settings,on:(k,f)=>events[k]=f,islandHost:{
    onChange:f=>events.state=f,render:f=>frame=f,focus:async id=>focused=id
  }}
  vm.runInNewContext(code,{desk})
  return {
    paint(s) {frame=undefined; events.state({version:1,rev:42,expanded:true,width:440,height:160,activities:[],...s}); return frame},
    click(act) {events.act?.({act}); return focused}
  }
}
test('idle is opt-in in both locales',()=>{
  for (const key of ['set','set.en']) assert.ok(manifest.split(/\r?\n/).some(line=>line.startsWith(key+'=idle ') && line.endsWith('switch 0')))
  assert.match(manifest,/^flash_idle=\{@idle\}$/m)
})
test('only the matching protocol and granted page get controls',()=>{
  const p=provider('zh')
  assert.equal(p.paint({version:2}),undefined)
  for (const surface of [undefined,{page:'activity'},{page:'clipboard',data:null}]) {
    const f=p.paint({surface})
    assert.equal(f.controls.length+f.body.length,0)
  }
  assert.equal(p.paint({expanded:false,surface:{page:'home',idle:[]}}).compact,undefined)
  assert.match(p.paint({expanded:false,surface:{page:'home',idle:['09:03']}}).compact[0],/09:03/)
})
test('the provider leaves publisher canvases intact and routes shortcuts by id',()=>{
  const p=provider('en')
  const activities=[{id:'weather',text:'sunny'},{id:'clock',text:'12:00',canvas:true}]
  const s={activities,focus:'clock',surface:{page:'activity'}}
  assert.equal(p.paint({...s,expanded:false}).compact,undefined)
  const f=p.paint(s)
  assert.equal(f.body.length,0)
  if (f.buttons) assert.equal(p.click(f.buttons[1].act),'clock')
})
const pages={
  home:{clock:'11:02',date:'12/29',timers:true,minutes:15},
  timer:{left:12,total:60,pending:60},watch:{elapsed:120},
  media:{title:'a;\nb',lyrics:['1','2'],position:10,duration:30,seek:true},
  jobs:{items:[{index:0,name:'task',value:0.5}]},
  audio:{volume:0.45,items:[{name:'out'}]},devices:{mic:'Mic',camera:'Camera',muted:false},
  files:{items:Array.from({length:12},(_,index)=>({index,name:'file'})),total:2,at:0,count:0},
  clipboard:{items:[{text:'a;\nb',index:2,transform:true}]},drop:{},
  notifications:{items:[{app:'a',title:'b',lines:['c']}]}
}
for(const lang of ['en','zh']) test(lang+' native page layouts',()=>{
  const p=provider(lang)
  for(const [page,data] of Object.entries(pages)){
    const f=p.paint({surface:{top:40,page,data}})
    assert.equal(f.rev,42)
    assert.ok(f.bodyHeight>=36 && f.bodyHeight<=420,page)
    assert.ok(f.body.length && f.body.length<=128,page)
    assert.ok(f.controls.length && f.controls.length<=64,page)
    assert.doesNotMatch(f.body.join(' '),/NaN|undefined|Infinity|[;\r\n]/)
    for(const {x,y,w,h,bind} of f.controls) assert.ok(bind && x>=0 && y>=0 && w>0 && h>0 && x+w<=440.01 && y+h<=f.bodyHeight,page+' '+bind)
  }
})

for (const lang of ['zh','en']) test(lang+' chrome, overflow and notification icons',()=>{
  const p=provider(lang)
  const list=Array.from({length:24},(_,index)=>({index,kind:'activity',name:'App '+index,selected:index===23,panel:true}))
  const f=p.paint({surface:{chrome:1,page:'activity',pages:list}})
  assert.ok(f.navHits.some(h=>h.bind==='pages'))
  assert.ok(f.navHits.some(h=>h.bind==='page.23'))
  assert.ok(f.navHits.some(h=>h.bind==='panel'))
  assert.ok(f.navHits.every(h=>h.x>=0 && h.x+h.w<=440 && h.y+h.h<=40))
  assert.ok(f.context.some(e=>e.bind==='publisher'))
  const n=p.paint({surface:{chrome:1,page:'notifications',data:pages.notifications}})
  assert.equal(n.logos[0].index,0)
  assert.ok(n.body.some(cmd=>cmd.includes(' 62 0 ')))
  assert.equal(n.controls[0].bind,'note.0')
  const slot={w:144,h:32}
  const c=p.paint({expanded:false,surface:{chrome:1,page:'timer',parts:[
    {...slot,kind:'timer',left:23,total:90},{...slot,kind:'activity',canvas:true},
    {...slot,kind:'media',cover:true,meter:true,text:'one;two'}],dots:[{kind:'watch',w:24,h:24}],
    alert:{kind:'message',sub:true}}})
  assert.match(c.parts[0].draw.join(' '),/0:23/)
  assert.equal(c.parts[1].draw.length,0)
  assert.ok(c.parts[2].cover && c.parts[2].meter)
  assert.ok(c.dots[0].draw.length)
  assert.ok(c.alert.icon && c.alert.sub)
  assert.ok(c.parts.every(slot=>slot.draw.every(cmd=>!cmd.includes(';'))))
})


test('shared layers use provider coordinates, not hit bounds',()=>{
  const p=provider('en',{look:'2'})
  const slot={kind:'media',w:180,h:32,cover:true,meter:true,text:'Playing'}
  const surface={motion:1,chrome:1,top:40,header:36,page:'media',tone:'#AACCEE',parts:[slot]}
  const small=p.paint({expanded:false,surface})
  const big=p.paint({activities:[{id:'workbench',text:'RAM'}],surface:{...surface,data:pages.media}})
  assert.equal(small.layers[0].id,big.layers[0].id)
  assert.equal(small.layers[0].source,'media.art')
  assert.equal(small.parts[0].layers[0].source,'media.meter')
  assert.equal(big.layers[0].y,40+(big.header?.length?36:0))
  assert.equal(big.controls[0].bind,'player')
  assert.equal(big.controls[0].y,0)
  assert.equal(small.bg,big.bg)
  assert.equal(small.transition.open.curve,'spring')
  const slow=provider('en',{motion:'220,40,450,19',bounce:'0'}).paint({expanded:false,surface})
  assert.ok(slow.transition.close.ms>small.transition.close.ms)
  assert.notEqual(slow.transition.open.curve,'spring')
  const side=p.paint({expanded:false,surface:{...surface,parts:[slot,{kind:'activity',canvas:true}]}})
  assert.equal(side.layers,undefined)
  assert.equal(side.parts[0].layers[0].source,'media.art')
  assert.equal(side.parts[1].draw.length,0)
  for(const state of [{...surface,parts:[{...slot,cover:false}]},{...surface,sensor:{}},{...surface,alert:{kind:'message'}}]) {
    assert.equal(p.paint({expanded:false,surface:state}).layers,undefined)
  }
  const notes=p.paint({surface:{...surface,page:'notifications',data:pages.notifications}})
  assert.equal(notes.layers[0].source,'notification.0')
  assert.equal(notes.controls[0].bind,'note.0')
})

test('API 11 notification settings and native controls fit both alert layouts',()=>{
  assert.match(manifest,/^api=11$/m)
  for (const k of ['note_mode','note_time','note_hover','note_count','note_glow','headset']) {
    assert.ok(manifest.includes('={@'+k+'}'))
    for (const prefix of ['set','set.en']) assert.ok(manifest.includes(prefix+'='+k+' |'))
  }
  for (const tip of [true,false]) {
    const f=provider('zh').paint({expanded:tip,width:tip?440:272,height:56,
      surface:{chrome:1,page:'home',alert:{kind:'message',tip,h:32,sub:true,reserve:68,stack:tip?0:10}}})
    for (const r of [f.alert.title,f.alert.sub,f.alert.icon]) {
      assert.ok(r.w>0 && r.h>0 && r.x+r.w<=(tip?348:204) && r.y+r.h<=(tip?32:46))
    }
  }
})
test('headset cells retain zero and omit unknown values without moving output bindings',()=>{
  for(const lang of ['zh','en']) for(const width of [380,440,720]) {
    const paint=battery=>provider(lang).paint({width,surface:{chrome:1,page:'audio',top:40,
      data:{volume:.3,items:[{name:'out',on:true}],headset:{name:'My AirPods',battery}}}})
    const f=paint({left:{level:0},right:{level:100},case:{level:30,charging:true}})
    assert.equal(f.bodyHeight,144)
    assert.equal(f.controls.find(c=>c.bind==='output.0').y,106)
    assert.equal(f.body.filter(op=>op.startsWith('ring ')).length,6)
    assert.ok(f.body.some(op=>op.endsWith(' 0%')) && f.body.some(op=>op.includes(' E945 ')))
    assert.ok(!paint({}).body.some(op=>op.startsWith('ring ')))
    assert.equal(paint({single:{level:80}}).body.filter(op=>op.startsWith('ring ')).length,2)
    const alert=provider(lang).paint({expanded:false,width:260,height:46,surface:{chrome:1,page:'home',
      alert:{kind:'message',sub:true,headset:0}}}).alert
    assert.ok(alert.draw.some(op=>op.startsWith('ring ')))
  }
})
