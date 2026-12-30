// Provider surface. The host keeps the original activity canvas and panel.
// All text entering the canvas is a single, bounded command argument.
const en = desk.lang === 'en'
const tr = (zh, english) => en ? english : zh
const clean = value => String(value ?? '').replace(/[;\r\n\t]/g, ' ').slice(0, 160)
function clock(seconds) {
  const n = Math.max(0, Math.floor(seconds || 0))
  const pad = x => String(x).padStart(2, '0')
  return (n >= 3600 ? Math.floor(n / 3600) + ':' : '') + pad(Math.floor(n / 60) % 60) + ':' + pad(n % 60)
}

// Public chrome v1. Coordinates are local to each slot.
const pageInfo = {
  home:['E80F','首页','Home'], timer:['E916','计时器','Timer'], watch:['EC92','秒表','Stopwatch'],
  media:['E8D6','正在播放','Now playing'], jobs:['E896','任务进度','Progress'],
  files:['E8B7','文件中转站','Files'], devices:['E720','设备','Devices'],
  audio:['E767','音量','Audio'], notifications:['EA8F','通知','Notifications'],
  weather:['E706','天气','Weather'],
  clipboard:['E77F','剪贴板','Clipboard'], activity:['EA86','活动','Activity']
}
const symbol = p => p.icon && p.icon!=='0' ? p.icon : pageInfo[p.kind]?.[0] || 'EA86'
const box = (x,y,w,h) => ({x,y,w,h})

function compact(p,idle,accent,dot,motion,root) {
  const {w,h,kind}=p
  const draw=[], slot={draw}
  if (!dot && p.canvas) return slot
  if (!dot && kind==='home') {
    if (idle?.length) draw.push(['text',7,0,w-14,h,12,'c','fg',clean(idle.join('    '))].join(' '))
    return slot
  }
  let label=p.text, color=p.color||accent, progress=p.value==null ? null : p.value/100
  const lyrics=desk.settings.show==='{lyric}' || desk.settings.show==null
  if (kind==='media') {
    if (desk.settings.show==='{title}') label=p.title || label
    else if (lyrics) label=p.lyric || p.title || label
  } else if (kind==='timer') {
    label=clock(p.left)
    color='#FFAC53'
    progress=p.left/Math.max(1,p.total)
  } else if (kind==='watch') {
    label=clock(p.elapsed)
    color='#FFAC53'
  } else if (kind==='files' && p.count!=null) {
    label=tr(p.count+' 个文件',p.count+' files')
  } else if (kind==='devices') {
    color=p.camera ? '#58DE98' : '#FFAC53'
  } else if (kind==='jobs') {
    color=p.state===4 ? '#FF726B' : p.state===8 ? '#FFCD54' : '#58DE98'
    progress=p.progress
  }
  const cy=h/2, cx=dot ? cy : cy+2
  const leading=dot || kind!=='activity' || (p.icon && p.icon!=='0') || progress!=null
  const radius=dot ? 8 : Math.min(10,cy-4)
  if (kind==='media' && p.cover) {
    const size=dot ? 18 : h-8
    const rect=box(cx-size/2,cy-size/2,size,size)
    if (motion) (root || slot).layers=[artwork(rect,size/2)]
    else slot.cover=rect
  } else if (progress!=null && progress>=0) {
    draw.push('ring '+cx+' '+cy+' '+radius+' 2.3 1 #FFFFFF30',
              'ring '+cx+' '+cy+' '+radius+' 2.3 '+Math.min(1,progress)+' '+color)
  } else if (leading) {
    const size=dot ? 12 : 15
    const icon=p.camera ? 'E714' : symbol(p)
    draw.push(['circle',cx,cy,radius+2,'#75EAD324'].join(' '))
    draw.push(['icon',cx-size/2,cy-size/2,size,icon,color].join(' '))
  }
  if (dot) return slot
  const x=leading ? h+1 : 12
  let end=w-8
  if (kind==='media' && p.meter) {
    end=w-36
    const rect=box(w-30,h*.23,19,h*.54)
    if (motion) (slot.layers ||= []).push({...rect,source:'media.meter'})
    else slot.meter=rect
  } else if (kind==='jobs' && progress>=0) {
    end-=42
    draw.push(['bold',end,0,42,h,12,'r',color,Math.round(progress*100)+'%'].join(' '))
  }
  if (kind==='media' && lyrics && label) {
    const width=Math.max(1,end-x), mid=Math.floor(h/2)
    if (p.artist && h>=26) {
      draw.push(['bold',x,mid-14,width,15,12,'l','fg',clean(label)].join(' '),
                ['text',x,mid+1,width,12,10,'l','fg2',clean(p.artist)].join(' '))
    } else draw.push(['bold',x,0,width,h,12.5,'l','fg',clean(label)].join(' '))
    return slot
  }
  const timed=kind==='watch' || kind==='timer'
  if (timed) label=label.replace(/^0(?=\d:)/,'')
  if (label) draw.push([timed?'bold':'text',x,0,Math.max(end-x,1),h,timed?12:12.5,'l',timed?color:'fg',clean(label)].join(' '))
  return slot
}

function shell(frame,s,accent) {
  const {surface:v,width:w}=s
  if (v.sensor) {
    const {w=120,h=6,stroke=2.4,opacity}=v.sensor
    const width=w-20, y=(h-stroke)/2
    const color=c=>opacity==null ? c : c.slice(0,7)+Math.round(opacity*255).toString(16).padStart(2,'0')
    const line=(length,c)=>['rect',10,y,length,stroke,stroke/2,color(c)].join(' ')
    frame.sensor=[line(width,'#92979F')]
  }
  frame.context=[
    {bind:'publisher',when:'publisher'}, {bind:'sep',when:'publisher'},
    {bind:'lead',text:tr('固定为主活动','Keep as main activity')},
    {bind:'leave',when:'publisher',text:tr('不在灵动岛显示','Hide from island')},
    {bind:'hush',when:'media',text:tr('隐藏此应用的播放','Hide playback from this app')},
    {bind:'hush',when:'jobs',text:tr('隐藏此应用的进度','Hide progress from this app')},
    {bind:'pages',text:tr('全部活动','All activities')},
    {bind:'sep',when:'system'}, {bind:'provider',when:'system'}
  ]
  if (v.alert) {
    // Keep notification content and actions in native slots.
    const {level,sub,tip,reserve=0,stack=0,headset}=v.alert
    const h=tip?v.alert.h:s.height-stack, width=(tip?w-24:w)-reserve
    const size=Math.min(h-6,30), draw=[]
    if (tip) draw.push(['rect',0,0,width,h,14,'#FFFFFF18'].join(' '))
    const alert=frame.alert={draw,icon:box(8,(h-size)/2,size,size),title:box(44,0,width-52,h)}
    if (headset!=null) {
      const r=Math.min(17,h/2-2), x=24
      alert.icon=box(x-r+3,h/2-r+3,2*r-6,2*r-6)
      draw.push('ring '+x+' '+(h/2)+' '+r+' 2 1 #FFFFFF30',
        'ring '+x+' '+(h/2)+' '+r+' 2 '+(headset/100)+' '+(headset<=20?'#FF887D':accent))
    }
    if (level!=null) {
      const bar=width-99
      draw.push(['rect',42,h/2-2.5,bar,5,2.5,'#FFFFFF32'].join(' '))
      if(level>0) draw.push(['rect',42,h/2-2.5,bar*level,5,2.5,accent].join(' '))
      alert.title=box(width-49,0,47,h)
    } else if (sub) {
      const split=Math.round(width*.45)
      alert.title=tip?box(42,0,split-50,h):box(46,h/2-18,width-56,18)
      alert.sub=tip?box(split,0,width-split-10,h):box(46,h/2,width-56,17)
    }
  }
  if (!s.expanded) {
    // Only one compact slot shares the island origin. Side slots and dots stay local.
    const motion=v.motion===1
    const root=v.parts?.length===1 && !v.alert && !v.sensor ? frame : null
    frame.parts=(v.parts||[]).map(p=>compact(p,v.idle,accent,false,motion,root))
    frame.dots=(v.dots||[]).map(p=>compact(p,v.idle,accent,true,motion))
    return
  }
  const pages=v.pages||[], nav=frame.nav=[], hits=frame.navHits=[]
  frame.labels=pages.map(p=>p.name || pageInfo[p.kind]?.[en?2:1] || p.kind)
  const active=pages.find(p=>p.selected)
  const tab=(x,width,icon,bind,on=false,live=false)=>{
    if(on) nav.push(['circle',x+width/2,20,14,'#75EAD324'].join(' '),
                    ['ring',x+width/2,20,14,1,1,accent].join(' '))
    nav.push(['icon',x+(width-14)/2,13,14,icon,on?accent:'#C3C6CE'].join(' '))
    if(live && !on) nav.push(['circle',x+width-6,10,2,accent].join(' '))
    hits.push({x,y:5,w:width,h:30,bind})
  }
  let right=w-12
  tab(right-=30,30,'E713','prefs')
  tab(right-=30,30,v.kept?'E77A':'E718','keep',v.kept)
  if (active?.panel) tab(right-=30,30,'E8A7','panel')
  const step=38, capacity=Math.max(2,Math.floor((right-18)/step))
  const more=pages.length>capacity
  const visible=pages.slice(0,more?capacity-1:capacity)
  if (more && active && !visible.includes(active)) visible[visible.length-1]=active
  let x=12
  for(const page of visible) {
    tab(x,step-2,symbol(page),'page.'+page.index,page.selected,page.active)
    x+=step
  }
  if(more) tab(x,step-2,'E712','pages')
  else if (v.battery && right-x>=48)
    nav.push(['text',x,0,right-x-7,40,11.5,'r','#A6A8AE',v.battery.level+'%'].join(' '))
}

// Lift dark cover colors enough to keep the playback controls legible.
function playbackColor(tone,accent) {
  if (!/^#[0-9a-f]{6}$/i.test(tone)) return accent
  const rgb=tone.slice(1).match(/../g).map(c=>parseInt(c,16))
  const light=rgb[0]*.213+rgb[1]*.715+rgb[2]*.072
  const lift=light<150 ? (150-light)/(255-light) : 0
  return '#'+rgb.map(n=>Math.round(n+(255-n)*lift).toString(16).padStart(2,'0')).join('')
}
// Both snapshots describe their own endpoint. No per-frame JS or media paths.
function artwork(rect,radius) {
  return {...rect,id:'album',source:'media.art',radius,follow:true,
    draw:['rect 0 0 24 24 5 #353945','icon 6 6 12 E8D6 #F1F3FA']}
}
function presentation(frame,s) {
  const v=s.surface
  if (v?.motion!==1) return
  const slow=desk.settings.motion==='220,40,450,19'
  const spring=desk.settings.bounce!=='0'
  frame.transition={
    open:{ms:slow?420:305,curve:spring?'spring':'smooth'},
    close:{ms:slow?360:245,curve:'smooth'},
    resize:{ms:slow?300:185,curve:'smooth'},
    page:{ms:slow?240:170,curve:'smooth'},
    split:0.47,lift:12,blend:0.4
  }
  frame.opacity=0.98
  if (desk.settings.look==='1') {
    frame.bg='#16161A'
    frame.opacity=0.74
  } else if (desk.settings.look==='2' && v.tone) {
    const tint=hex=>Math.round(5+0.3*parseInt(hex,16)).toString(16).padStart(2,'0')
    frame.bg='#'+v.tone.slice(1).match(/../g).map(tint).join('')
  }
}

function paint(s) {
  const surface = s.surface || {}
  const frame = {rev: s.rev, body: [], controls: []}
  const w = s.width, h = s.height, data = surface.data
  const ink = '#FFFFFF', dim = '#B4BDCE', accent = '#75EAD3'
  const text = (x,y,width,height,size,align,color,label) =>
    frame.body.push(['text',x,y,width,height,size,align,color,clean(label)].join(' '))
  const rect = (x,y,width,height,radius,color) =>
    frame.body.push(['rect',x,y,width,height,radius,color].join(' '))
  const icon = (x,y,size,code,color=ink) =>
    frame.body.push(['icon',x,y,size,code,color].join(' '))
  const hit = (x,y,w,h,bind) => frame.controls.push({x,y,w,h,bind})
  function button(x,y,bw,bh,label,bind,on=false) {
    rect(x,y,bw,bh,Math.min(bh/2,12),on ? '#28555E' : '#FFFFFF14')
    text(x,y,bw,bh,12,'c',on ? accent : ink,label)
    hit(x,y,bw,bh,bind)
  }
  function group(x,y,width,items,height=30) {
    const bw = (width - 5*(items.length-1))/items.length
    items.forEach(([label,bind,on],i) => button(x+(bw+5)*i,y,bw,height,label,bind,on))
  }
  function track(x,y,width,value) {
    rect(x,y,width,4,2,'#FFFFFF32')
    if (value > 0) rect(x,y,width*Math.min(value,1),4,2,accent)
  }
  function pager(y) {
    if (!(data.total > 1)) return
    if (data.at > 0) button(16,y,30,26,'‹','leaf.0')
    text(46,y,56,26,11,'c',dim,(data.at+1)+' / '+data.total)
    if (data.at+1 < data.total) button(102,y,30,26,'›','leaf.1')
  }
  function empty(label) {
    text(16,8,w-32,32,13,'c',dim,label)
  }
  const current = s.activities.find(a => a.id === s.focus)
  // Each provider chooses its own visual layout.
  if (surface.chrome===1) shell(frame,s,accent)
  frame.bg = desk.settings.color || '#142039'
  frame.radius = s.expanded ? 24 : 14
  frame.draw = ['circle 4 4 38 #668AFF26', 'circle '+(w-8)+' '+h+' 54 #49E3CE20']
  presentation(frame,s)
  if (!s.expanded && current && current.text && !current.canvas && w>95) {
    const color = current.level==='urgent' ? '#FFBD73' : accent
    frame.compact = [
      'ring 17 '+(h/2)+' 7 2 1 #FFFFFF33',
      'ring 17 '+(h/2)+' 7 2 '+((current.value??100)/100)+' '+color,
      'text 32 0 '+(w-42)+' '+h+' 12 l #FFFFFF '+clean(current.text)
    ]
  }
  if (s.expanded && s.activities.length) {
    frame.header=[]
    frame.buttons=[]
    const count=Math.min(4,s.activities.length), cell=(w-32)/count
    s.activities.slice(0,count).forEach((a,i)=>{
      const x=16+cell*i
      frame.header.push('rect '+x+' 2 '+(cell-4)+' 28 10 '+(a.id===s.focus ? '#387E86':'#FFFFFF19'))
      frame.header.push('text '+(x+4)+' 2 '+(cell-12)+' 28 11 c #FFFFFF '+clean(a.text||a.id))
      frame.buttons.push({x,y:2,w:cell-4,h:28,act:'focus.'+i})
    })
  }
  if (!s.expanded) {
    if (!current && surface.page === 'home' && surface.idle?.length) {
      frame.compact = ['text 8 0 '+(w-16)+' '+h+' 12 c '+ink+' '+clean(surface.idle.join('    '))]
    }
    return frame
  }
  if (!data) return frame
  const top=surface.top+(frame.header?.length ? surface.header : 0)
  const d = data
  // Layout belongs to the provider. Keep page heights stable while paging.
  const rows = d.items?.length || 0
  const heights = {
    home:130, media:Math.max(74,(d.lyrics?.length || 0)*24)+34,
    timer:62, watch:62, jobs:d.total>1 ? 252 : 8+42*rows,
    audio:44+32*rows+(d.headset?68:0), devices:84, drop:112,
    files:rows ? 46+(d.total>1 ? 2 : Math.ceil(rows/6))*78 : 92,
    clipboard:rows ? 44+(d.total>1 ? 3 : Math.ceil(rows/2))*30 : 64,
    notifications:surface.page==='notifications' && rows ?
      d.items.reduce((h,n)=>h+30+17*Math.max(1,n.lines.length),8) : 64
  }
  frame.bodyHeight = heights[surface.page]
  switch (surface.page) {
    case 'home': {
      frame.body.push('ring 65 57 40 3 1 #FFFFFF29','ring 65 57 40 3 '+(Number(d.clock.split(':')[1])/60)+' '+accent)
      text(21,39,88,34,20,'c',ink,d.clock)
      text(21,67,88,16,10,'c',dim,d.date)
      const width = w-146
      const quick = ['E7ED',d.muted?'E74F':'E767','E708','E7C5','E72E','E9D9']
      quick.forEach((code,i)=>{
        const x=128+i*width/6
        rect(x,10,width/6-5,38,16,[d.dnd,d.muted,d.dark][i] ? '#28555E' : '#FFFFFF14')
        icon(x+width/12-11,20,18,code,accent)
        hit(x,10,width/6-5,38,'quick.'+i)
      })
      if (d.timers) {
        group(128,56,width,[['5m','timer.300'],['25m','timer.1500'],['45m','timer.2700'],[tr('秒表','Watch'),'watch']])
        group(128,91,width,[['−','minutes.0'],[d.minutes+'m','timer.'+(d.minutes*60),true],['+','minutes.1']],25)
      }
      break
    }
    case 'media': {
      const height = frame.bodyHeight-34
      const y = (height-74)/2
      if (surface.motion===1) {
        frame.layers=[artwork(box(18,top+y,74,74),37)]
      }
      if (d.sourceIcon && frame.layers) frame.layers.push({...box(73,top+y+55,18,18),source:'media.source'})
      hit(18,y,74,74,'player')
      const right = d.lyrics.length ? Math.min(310,w*0.57) : w-16
      text(108,y,right-108,21,15,'l',ink,d.title)
      text(108,y+21,right-108,18,12,'l',dim,d.artist)
      const tint=playbackColor(surface.tone,accent)
      // Reserve the same space while paused so the buttons stay under the pointer.
      const meter=d.meter && frame.layers
      const step=meter ? Math.min(36,(right-129)/4) : 36
      if (meter && d.playing) frame.layers.push({...box(103+step*4,top+y+46,19,20),source:'media.meter',color:tint})
      ;['E892',d.playing?'E769':'E768','E893',d.muted?'E74F':'E767'].forEach((code,i)=>{
        icon(100+i*step+(step-18)/2,y+47,18,code,i===1 ? tint : ink)
        hit(100+i*step,y+40,step-2,33,i===3 ? 'mute' : 'media.'+i)
      })
      d.lyrics.forEach((l,i)=>text(right+4,(height-24*d.lyrics.length)/2+i*24,w-right-20,24,
        i===d.line ? 14 : 12,'c',i===d.line ? accent : dim,l))
      text(16,height+2,60,22,11,'l',dim,clock(d.position))
      text(w-76,height+2,60,22,11,'r',dim,clock(d.duration))
      track(78,height+11,w-156,d.position/Math.max(1,d.duration))
      if (d.seek) hit(78,height,w-156,25,'seek')
      break
    }
    case 'timer':
    case 'watch': {
      const timer = surface.page === 'timer'
      const shown = timer ? d.left : d.elapsed
      text(18,0,132,32,24,'l',ink,clock(shown))
      text(18,31,132,18,11,'l',dim,timer ? clock(d.total) : tr('秒表','Stopwatch'))
      if (timer) track(18,51,118,shown/Math.max(1,d.total))
      const toggle = [d.running ? tr('暂停','Pause') : tr('继续','Resume'),timer ? 'pause':'watch',true]
      const stop = [tr('停止','Stop'),'stop']
      group(154,10,w-172,d.pending && timer ?
        [['+'+Math.ceil(d.pending/60)+'m','add.'+d.pending], [tr('替换','Replace'),'swap'], [tr('保留','Keep'),'keep']] :
        timer ? [toggle,['+1m','add.60'],['+5m','add.300'],stop] : [toggle,stop])
      break
    }
    case 'jobs':
      d.items.forEach((j,i) => {
        const y = i*42
        text(18,y,w-115,26,13,'l',ink,j.name)
        const status = j.completed ? (j.failed ? tr('失败','Failed') : tr('完成','Done')) :
          j.value < 0 ? '…' : Math.round(j.value*100)+'%'
        text(w-96,y,78,26,12,'r',j.failed || j.state===4 ? '#FF6961':accent,status)
        if (!j.completed) track(18,y+29,w-36,j.value)
        hit(16,y,w-32,39,(j.completed ? 'past.' : 'job.')+j.index)
      })
      pager(210)
      break
    case 'audio': {
      button(16,0,78,30,d.muted ? tr('取消静音','Unmute') : tr('静音','Mute'),'mute',d.muted)
      if (d.liveVolume) {
        frame.layers=[
          {...box(112,top+14,w-192,4),source:'audio.volume'},
          {...box(w-74,top,55,30),source:'audio.percent'}
        ]
      } else {
        track(112,14,w-192,d.muted ? 0 : d.volume)
        text(w-74,0,55,30,12,'r',ink,Math.round(100*(d.volume||0))+'%')
      }
      hit(112,2,w-192,28,'volume')
      if (d.headset) {
        const {name,battery:b} = d.headset
        const cells = [[tr('左耳','Left'),b.left],[tr('右耳','Right'),b.right],
          [tr('充电盒','Case'),b.case],[tr('耳机','Headset'),b.single]].filter(([,cell])=>cell)
        rect(16,36,w-32,60,15,'#FFFFFF0F')
        icon(27,55,21,'E7F6',accent)
        const cellWidth=Math.min(82,Math.floor((w-172)/Math.max(cells.length,1)))
        const start=w-22-cellWidth*cells.length
        text(57,43,start-62,24,12,'l',ink,name,true)
        text(57,67,start-62,19,11,'l',dim,tr('已连接','Connected'))
        if (!cells.length) text(w-170,43,141,45,11,'r',dim,tr('未报告电量','No battery level'))
        cells.forEach(([label,cell],i)=>{
          const x=start+i*cellWidth, cy=66, color=cell.level<=20 && !cell.charging ? '#FF887D' : accent
          frame.body.push('ring '+(x+13)+' '+cy+' 10 2.5 1 #FFFFFF24',
            'ring '+(x+13)+' '+cy+' 10 2.5 '+(cell.level/100)+' '+color)
          if (cell.charging) icon(x+7,60,12,'E945',accent)
          text(x+27,46,cellWidth-28,18,10.5,'l',dim,label)
          text(x+27,64,cellWidth-28,21,12,'l',ink,cell.level+'%',true)
        })
      }
      const offset=d.headset?68:0
      d.items.forEach((item,i) => button(16,38+offset+i*32,w-32,28,(item.on ? '✓  ' : '')+item.name,'output.'+i,item.on))
      break
    }
    case 'files': {
      if (!d.items.length) {
        empty(tr('把文件拖到这里暂存','Drop files here to keep them handy'))
        if (d.undo) button(w/2-60,44,120,30,tr('撤销清空','Undo clear'),'undo')
        break
      }
      const size = (w-32)/6
      d.items.forEach((f,i) => {
        const x = 16+(i%6)*size, y = Math.floor(i/6)*78
        rect(x,y,size-4,72,10,f.selected ? '#28555E' : '#FFFFFF0D')
        icon(x+size/2-14,y+15,24,'E8A5',f.missing ? '#FF6961':accent)
        text(x+3,y+45,size-10,21,11,'c',dim,f.name)
        hit(x,y,size-4,72,'file.'+f.index)
        text(x,y,22,22,13,'c',accent,f.selected ? '✓' : '○')
        hit(x,y,22,22,'mark.'+f.index)
        text(x+size-27,y,22,22,14,'c',dim,'×')
        hit(x+size-27,y,22,22,'remove.'+f.index)
      })
      const y = (d.total>1 ? 2 : Math.ceil(d.items.length/6))*78
      pager(y)
      group(142,y,w-158,[[tr('复制','Copy')+' ('+d.count+')','copy',true],[tr('清空','Clear'),'clear']])
      break
    }
    case 'drop':
      group(18,10,w-36,[[tr('暂存文件','Keep files'),'drop.0',true],[tr('复制路径','Copy paths'),'drop.1']],80)
      break
    case 'weather': {
      const days=(d.days||[]).slice(0,4)
      const today=days.find(day=>day.today)
      const next=days.filter(day=>!day.today).slice(0,3)
      const ready=Number.isFinite(d.temp)
      frame.bodyHeight=ready && next.length ? 196 : 104
      rect(14,4,w-28,84,16,'#FFFFFF12')
      text(28,11,w-132,20,13,'l',ink,d.city||tr('天气','Weather'),true)
      icon(w-47,16,13,'E70F',dim)
      hit(w-58,6,36,32,'prefs')
      if (!ready) {
        text(28,34,w-168,42,13,'l',dim,d.message||tr('天气…','Weather…'))
        button(w-128,43,98,28,tr('设置城市','Set city'),'prefs')
        break
      }
      function sky(x,y,k,code,day=true) {
        const dot=(dx,dy,r,tint)=>frame.body.push(['circle',x+dx*k,y+dy*k,r*k,tint].join(' '))
        const glow=day?'#FFD06C':'#BEC8FF'
        if (!code) {
          dot(0,0,7,glow)
          if (day) for(let i=0;i<8;i++) dot(11*Math.cos(i*Math.PI/4),11*Math.sin(i*Math.PI/4),1.3,glow)
          else dot(2,-2,2,'#99A6DF')
          return
        }
        if (code<3) dot(6,-5,6,glow)
        const base=code<=3?3:0
        dot(-7,base,5,ink)
        dot(0,base-3,8,ink)
        dot(7,base,5,ink)
        rect(x-7*k,y+base*k,14*k,5*k,k,ink)
        if (code===45 || code===48) {
          for (const dy of [8,11]) rect(x-9*k,y+dy*k,18*k,1.4*k,k,dim)
        } else if (code>3) {
          const snow=code>=71 && code<=77 || code===85 || code===86
          for (const dx of [-6,0,6]) {
            if (snow) dot(dx,9,1.6,'#C1E7FF')
            else rect(x+dx*k,y+7*k,1.8*k,4*k,k,code>=95 && dx===0 ? glow : '#71C8FF')
          }
        }
      }
      text(26,30,111,48,31,'l',ink,d.temp+'°C',true)
      const feels=d.feels==null?'':tr('体感 ','Feels like ')+d.feels+'°'
      text(142,32,w-240,22,14,'l',ink,d.name+'   '+feels,true)
      if(today) text(142,56,w-240,17,12,'l',dim,tr('今天  ','Today  ')+today.low+'° / '+today.high+'°')
      sky(w-85,48,1.85,d.code,d.day)
      const cw=(w-28)/Math.max(1,next.length)
      next.forEach((day,i)=>{
        const x=14+i*cw
        if(i) rect(x-.5,102,1,66,.5,'#FFFFFF26')
        text(x,96,cw,18,12,'c',dim,day.weekday+'  '+day.date.slice(5))
        sky(x+cw/2-33,133,.86,day.code)
        text(x+cw/2-14,120,cw/2+12,26,11.5,'l',ink,day.name)
        text(x,148,cw,22,13,'c',ink,day.low+'° / '+day.high+'°',true)
      })
      if(next.length) text(16,172,w-32,16,10,'r',dim,'Open-Meteo')
      break
    }
    case 'clipboard':
      if (!d.items.length) { empty(tr('还没有复制记录','No clipboard history')); break }
      d.items.forEach((c,i) => {
        const y = 30*Math.floor(i/2), width = (w-32)/2, x = 16+(i%2)*width
        text(x+4,y,width-78,27,12,'l',ink,c.text)
        hit(x,y,width-74,27,'copy.'+c.index)
        const tools = [['×','remove'],[c.pinned ? '◆':'◇','pin']]
        if (c.transform) tools.push(['↗','transform'])
        tools.forEach(([label,k],n)=>{
          text(x+width-24*(n+1),y,22,27,13,'c',dim,label)
          hit(x+width-24*(n+1),y,22,27,k+'.'+c.index)
        })
      })
      const bottom = d.total>1 ? 90 : Math.ceil(d.items.length/2)*30
      pager(bottom)
      button(w-102,bottom,86,27,tr('清空','Clear'),'clear')
      break
    case 'notifications': {
      if (!d.items.length) {
        if (d.allowed) empty(tr('暂无通知','No recent notifications'))
        else button(32,5,w-64,32,tr('允许读取通知','Allow notification access'),'ask')
      }
      let y=0
      d.items.forEach((note,i)=>{
        const height=30+17*Math.max(1,note.lines.length)
        const left=surface.chrome===1 ? 62 : 18
        if (surface.motion===1) {
          ;(frame.layers ||= []).push({...box(18,top+y+5,34,34),source:'notification.'+i})
        } else if (surface.chrome===1) (frame.logos ||= []).push({index:i,x:18,y:y+5,w:34,h:34})
        text(left,y,w-left-18,24,13,'l',ink,note.app+'  ·  '+note.title,true)
        note.lines.forEach((l,k)=>text(left,y+23+k*17,w-left-18,17,12,'l',dim,l))
        hit(16,y,w-32,height-2,'note.'+i)
        y+=height
      })
      break
    }
    case 'devices': {
      let y=0
      if (d.camera) {
        button(16,y,w-32,32,tr('摄像头','Camera')+'  ·  '+d.camera,'who.1')
        y+=36
      }
      if (d.mic) {
        button(16,y,w-159,32,tr('麦克风','Mic')+'  ·  '+d.mic,'who.0')
        if (d.muted!=null) button(w-135,y,119,32,d.muted ? tr('取消静音','Unmute') : tr('静音','Mute'),'mic',d.muted)
      }
    }
  }
  return frame
}

let last
function render(s) {
  if (!s || s.version !== 1) return
  last=s
  desk.islandHost.render(paint(s))
}
desk.islandHost.onChange(render)
desk.on('set',()=>render(last))
desk.on('act',({act})=>{
  if (!act.startsWith('focus.')) return
  const a = last?.activities[Number(act.slice(6))]
  if (a) desk.islandHost.focus(a.id).catch(e => console.warn(String(e)))
})
