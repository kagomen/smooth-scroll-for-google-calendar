/* WeekScroll. Uses the native mini calendar. Only the on/off state
   is saved locally. No Google API, analytics,
   synthetic keyboard shortcuts, or full-page URL navigation. */
(() => {
  'use strict';
  const DAY=86400000, WEEK=7*DAY;
  const visible=el=>!!el && el.getClientRects().length && el.getBoundingClientRect().width>2 &&
    getComputedStyle(el).visibility!=='hidden';
  const norm=s=>(s||'').normalize('NFKC').trim().replace(/\s+/g,' ');
  const label=el=>norm(el.getAttribute('aria-label') || el.getAttribute('data-tooltip') || el.title);
  const months='january february march april may june july august september october november december'.split(' ');
  const valid=(y,m,d)=>{
    const t=Date.UTC(y,m-1,d), date=new Date(t);
    return date.getUTCFullYear()===y && date.getUTCMonth()===m-1 && date.getUTCDate()===d ? t:null;
  };
  function monthLabel(str) {
    const jp=str.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
    if(jp) return valid(+jp[1],+jp[2],1);
    const en=str.toLowerCase().match(/\b([a-z]+)\s+(\d{4})\b/);
    if(en) return valid(+en[2],months.indexOf(en[1])+1,1);
    return null;
  }
  function keyDate(el) {
    const k=Number(el.getAttribute('data-datekey'));
    if(!Number.isInteger(k)) return null;
    return valid(1970+Math.floor(k/512), (k>>5)&15, k&31);
  }
  function route() {
    const m=location.pathname.match(/^\/calendar(?:\/u\/[^/]+)?(?:\/r)?(?:\/(customweek)(?:\/(\d{4})\/(\d{1,2})\/(\d{1,2}))?)?\/?$/);
    if(!m) return null;
    if(!m[1] && ![...document.querySelectorAll('header button,[role=banner] [role=button],button[aria-haspopup]')].some(
        el=>visible(el) && [norm(el.textContent),label(el)].some(t=>/^[234]\s*(?:週間?|weeks?)/i.test(t))))return null;
    const now=new Date();
    return {date:m[2]?valid(+m[2],+m[3],+m[4]):Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())};
  }
  function firstDay(main) {
    const dates=new Set();
    for(const el of main.querySelectorAll('[data-datekey]')) {
      const d=keyDate(el);
      if(d!==null && visible(el)) dates.add(d);
    }
    if(![14,21,28].includes(dates.size))return null;
    const list=[...dates].sort((a,b)=>a-b);
    return list.every((v,i)=>v===list[0]+i*DAY)?list[0]:null;
  }
  function dayNumber(b) {
    const text=norm(b.textContent);
    const m=text.match(/^(?:\d{1,2}月\s*|[A-Za-z]{3,9}\.?\s+)?(\d{1,2})日?$/) ||
      label(b).match(/(?:^|月\s*)(\d{1,2})日/) || label(b).match(/^(?:[a-z]+ )?(\d{1,2}),/i);
    return m?Number(m[1]):null;
  }
  function mini(main) {
    for(const grid of document.querySelectorAll('[role=grid][aria-label],table[aria-label]')) {
      if(!visible(grid)||grid===main||grid.getBoundingClientRect().width>420||grid.closest('[role=dialog]'))continue;
      const base=monthLabel(label(grid));
      if(base===null)continue;
      const buttons=[...grid.querySelectorAll('button,[role=button]')].filter(b=>visible(b) &&
        !b.querySelector('button') && dayNumber(b)!==null);
      if(buttons.length<28 || buttons.length>42)continue;
      const first=buttons.findIndex(b=>dayNumber(b)===1);
      if(first<0 || first>6)continue;
      const map=new Map();
      buttons.forEach((b,i)=>{
        const d=base+(i-first)*DAY;
        if(new Date(d).getUTCDate()===dayNumber(b))map.set(d,b);
      });
      if(map.size===buttons.length)return {base,map,grid};
    }
    return null;
  }
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  function navButton(cal,dir,main) {
    const re=dir>0?/^(?:翌月|次の月|次月|next month)$/i:/^(?:前月|前の月|previous month)$/i;
    const pos=cal.grid.getBoundingClientRect();
    return [...document.querySelectorAll('button[aria-label],[role=button][aria-label]')].find(b=>{
      if(!re.test(label(b))||main.contains(b)||!visible(b)||b.closest('header,[role=banner],[role=dialog]'))return false;
      const r=b.getBoundingClientRect();
      return r.left>=pos.left-36 && r.right<=pos.right+36 && r.top>=pos.top-95 && r.bottom<=pos.top+12;
    });
  }
  let message;
  function hint(key) {
    const s=chrome.i18n.getMessage(key);
    if(message?.isConnected && message.textContent===s)return;
    message?.remove();
    const el=message=document.createElement('div');
    el.setAttribute('role','status');
    el.style.cssText='position:fixed;bottom:26px;left:50%;transform:translateX(-50%);background:#163c45;color:white;z-index:2147483646;padding:12px 19px;border-radius:9px;pointer-events:none;font:14px/1.65 system-ui;max-width:90vw;box-shadow:0 3px 12px #0002';
    el.textContent=s; document.body.append(el);
    setTimeout(()=>el.remove(),3900);
  }
  const edit='input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]';
  const block='[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[aria-modal=true],dialog[open]';
  const unsafe=()=>document.activeElement?.matches(edit)||[...document.querySelectorAll(block)].some(visible);
  function canvas(main) {
    const host=main.isConnected ? main : document.querySelector('main,[role=main]');
    if(!host)return null;
    const parent=host.getBoundingClientRect();
    const choices=[...host.querySelectorAll('[role=grid]')].filter(g=>
      visible(g) && g.offsetWidth>host.clientWidth*.65 && !g.closest('[aria-hidden=true]'));
    // Calendar may keep the outgoing grid mounted to the left or right.
    return choices.sort((a,b)=>Math.abs(a.getBoundingClientRect().left-parent.left)-
                                Math.abs(b.getBoundingClientRect().left-parent.left))[0] || host;
  }
  function finishSideways(main) {
    const host=main.isConnected ? main : document.querySelector('main,[role=main]');
    for (const a of host?.getAnimations?.({subtree:true}) || []) {
      try {
        const el=a.effect?.target;
        if(!el || a.playState!=='running' || el.offsetWidth<host.clientWidth*.5 ||
           !Number.isFinite(a.effect.getComputedTiming().endTime))continue;
        const frames=a.effect.getKeyframes();
        if(frames.some(k=>k.transform || k.translate || k.left || k.right || k.marginLeft))a.finish();
      } catch { /* Detached animation, nothing left to finish. */ }
    }
  }
  // Only keep a local, inert visual copy during the motion. Never copy input
  // widgets, external resources, app controllers or live Google event handlers.
  function measure(main, count) {
    const grid=canvas(main);
    if(!grid || !grid.cloneNode)return null;
    const box=grid.getBoundingClientRect();
    if(box.height<160 || box.width<220)return null;
    const lines=[...grid.querySelectorAll('[role="row"]')].map(e=>e.getBoundingClientRect())
      .filter(r=>r.width>box.width*.65 && r.height>box.height/(count*1.7))
      .sort((a,b)=>a.top-b.top);
    let head=0, step=box.height/count;
    if(lines.length===count) {
      head=Math.max(0,lines[0].top-box.top);
      step=(lines[count-1].bottom-lines[0].top)/count;
    }else{
      const c=grid.querySelector('[role=columnheader]');
      if(c)head=Math.min(48,Math.max(0,c.getBoundingClientRect().bottom-box.top));
      step=(box.height-head)/count;
    }
    return {grid,box,head,step};
  }
  // Read only the number at the top of each day. The sidebar, event chips
  // and task controls are deliberately outside the styling selector.
  function monthSplit(days) {
    if(!days.length)return null;
    let at=days.length;
    for(let i=0;i<days.length;i++){
      const d=days[i];
      if(!Number.isInteger(d)||d<1||d>31)return null;
      if(i && d!==days[i-1]+1){
        if(d!==1||days[i-1]<28||at!==days.length)return null;
        at=i;
      }
    }
    return {at,first:at*2>=days.length};
  }
  function dateNumber(s) {
    const text=norm(s);
    const m=/^(?:\d{1,2}月\s*|[A-Za-z]{3,9}\.?\s+)?(\d{1,2})日?$/.exec(text);
    return m?+m[1]:0;
  }
  function dateLabels(grid,count){
    const base=grid.getBoundingClientRect();
    if(base.width<180||base.height<130)return [];
    const rows=[...grid.querySelectorAll('[role=row]')].map(el=>{
      const {top,left,width,height}=el.getBoundingClientRect();
      return {top,left,width,height};
    })
      .filter(r=>r.height>base.height/(count*1.7) && r.width>base.width*.65)
      .sort((a,b)=>a.top-b.top);
    if(rows.length!==count)return [];
    const cols=7;
    const out=Array(count*cols).fill(null);
    const walk=document.createTreeWalker(grid,NodeFilter.SHOW_TEXT);
    for(let t=walk.nextNode();t;t=walk.nextNode()){
      const el=t.parentElement;
      if(!el||!dateNumber(t.data)||el.closest('[role=columnheader],[role=dialog],[draggable=true],input,textarea'))continue;
      const range=document.createRange();
      range.selectNodeContents(t);
      const box=range.getBoundingClientRect();
      if(box.width<2 || box.height<6 || box.height>40)continue;
      const cy=box.top+box.height/2, cx=box.left+box.width/2;
      const row=rows.findIndex(r=>cy>=r.top-1 && cy<r.top+Math.min(35,r.height*.55));
      if(row<0)continue;
      const x=(cx-rows[row].left)*cols/rows[row].width;
      if(x<0||x>=cols||Math.abs(x%1-.5)>.39)continue;
      const slot=row*cols+Math.floor(x);
      if(out[slot] && out[slot].y<=cy)continue;
      let tag=el;
      // Google sometimes renders "1月 1日" in separate spans.
      while(tag.parentElement && tag.parentElement!==grid &&
            tag.parentElement.getBoundingClientRect().height<=42 &&
            dateNumber(tag.parentElement.textContent)===dateNumber(t.data))tag=tag.parentElement;
      if(tag.getBoundingClientRect().height>44)continue;
      out[slot]={tag,n:dateNumber(t.data),y:cy};
    }
    return out.every(Boolean)?out:[];
  }
  const toneAttr='data-ws-adjacent';
  function clearTones(root){
    root.querySelectorAll('['+toneAttr+']').forEach(el=>el.removeAttribute(toneAttr));
  }
  function markDates(grid,count,arrival,dir,snapshot,expected){
    if(!grid?.querySelectorAll || typeof NodeFilter==='undefined')return;
    const labels=dateLabels(grid,count);
    const split=monthSplit(labels.map(o=>o.n));
    // A partial render is not evidence that the month boundary disappeared.
    if(!split){if(!snapshot)clearTones(grid);return;}
    if(snapshot && snapshot!==true){
      snapshot.days=labels.map(o=>o.n);
      snapshot.labels=labels;
      if(expected && !snapshot.days.every((d,i)=>d===expected.days[i]))return;
    }
    // Match the first shared day to the destination, so all visible weeks
    // change tone together while the two grids are sliding vertically.
    if(arrival){
      const here=dir>0?7:0, there=dir>0?0:7;
      const sharedIsMain=(there<arrival.at)===arrival.first;
      split.first=(here<split.at)===sharedIsMain;
    }
    setDateTones(grid,labels,split);
    return split;
  }
  function setDateTones(grid,labels,split){
    const dim=new Set();
    labels.forEach(({tag},i)=>{
      if((i<split.at)!==split.first)dim.add(tag);
    });
    for(const el of grid.querySelectorAll('['+toneAttr+']'))if(!dim.has(el))el.removeAttribute(toneAttr);
    for(const el of dim)if(!el.hasAttribute(toneAttr))el.setAttribute(toneAttr,'');
  }
  let toneFrame=0, ruledGrid=null, partialFrames=0;
  function updateRule(m){
    const grid=m?.grid;
    if(ruledGrid && ruledGrid!==grid){
      ruledGrid.removeAttribute('data-ws-rule');
      ruledGrid.style.removeProperty('--ws-weekday-height');
      ruledGrid=null;
    }
    if(!grid)return 0;
    const cap=fixedHeader(grid,m.box,m.head);
    if(!cap || !grid.querySelector('[role=columnheader]')){
      updateRule(null);
      return cap;
    }
    if(ruledGrid!==grid){
      grid.setAttribute('data-ws-rule',getComputedStyle(grid).position);
      ruledGrid=grid;
    }
    if(grid.style.getPropertyValue('--ws-weekday-height')!==cap+'px')
      grid.style.setProperty('--ws-weekday-height',cap+'px');
    return cap;
  }
  function refreshTones(){
    toneFrame=0;
    if(!enabled||overlay)return;
    const main=document.querySelector('main,[role=main]');
    if(!main){updateRule(null);return;}
    if(!route()){
      updateRule(null);
      clearTones(main);
      return;
    }
    const count=weeks(), m=measure(main,count);
    updateRule(m);
    // A late Calendar mutation can temporarily remove a date label. Leave
    // the current tint in place until the next complete layout is available.
    if(m && markDates(m.grid,count,null,0,true)){partialFrames=0;return;}
    if(++partialFrames<=3){queueTones();return;}
    clearTones(main);
  }
  function queueTones(){
    if(enabled&&!toneFrame&&!overlay)toneFrame=requestAnimationFrame(refreshTones);
  }
  function observeDates(){
    if(!enabled||observer)return;
    if(!document.documentElement){
      document.addEventListener('DOMContentLoaded',observeDates,{once:true});
      return;
    }
    observer=new MutationObserver(changes=>{
      for(const c of changes){
        const el=c.target.nodeType===1?c.target:c.target.parentElement;
        if(el?.closest('main,[role=main],title') || [...c.addedNodes].some(n=>n.nodeType===1&&
          (n.matches('main,[role=main]')||n.querySelector('main,[role=main]')))){
          queueTones();break;
        }
      }
    });
    observer.observe(document.documentElement,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['data-datekey']});
    addEventListener('resize',queueTones);
    addEventListener('pageshow',queueTones);
    addEventListener('popstate',queueTones);
    document.fonts?.ready.then(queueTones);
    queueTones();
  }
  // The logical row boundary can be above the painted bottom of Japanese
  // weekday glyphs. Reserve the full line using live text geometry.
  function fixedHeader(grid,box,head){
    let lower=head;
    const labels=grid.querySelectorAll('[role=columnheader]');
    for(const cell of labels){
      const walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
      for(let t=walker.nextNode();t;t=walker.nextNode()){
        if(!t.data.trim())continue;
        const text=document.createRange();
        text.selectNodeContents(t);
        const r=text.getBoundingClientRect();
        if(r.width>1 && r.height>5 && r.top<box.top+head+3)
          lower=Math.max(lower,r.bottom-box.top);
      }
    }
    return head>0?Math.min(head+8,Math.ceil(lower+5)):0;
  }

  function surface(el) {
    for(let p=el;p;p=p.parentElement){
      const bg=getComputedStyle(p).backgroundColor;
      if(bg && bg!=='transparent'&&!bg.startsWith('rgba('))return bg;
    }
    return matchMedia('(prefers-color-scheme:dark)').matches?'#202124':'white';
  }
  function copyGrid(m,frame) {
    const {grid,box}=m;
    const copy=grid.cloneNode(true);
    copy.querySelectorAll('script,style,link,iframe,object,embed,video,audio,source,img,form,input,textarea,select').forEach(n=>n.remove());
    for(const n of [copy,...copy.querySelectorAll('*')]){
      for(const name of n.getAttributeNames()){
        if(/^(?:id$|for$|js|on|tabindex$|autofocus$|href$|src|draggable$|contenteditable$)/i.test(name))n.removeAttribute(name);
      }
    }
    const cs=getComputedStyle(grid);
    Object.assign(copy.style,{position:'absolute',inset:'0 auto auto 0',margin:'0',boxSizing:'border-box',
      width:box.width+'px',height:box.height+'px',maxWidth:'none',maxHeight:'none',
      font:cs.font,color:cs.color,direction:cs.direction,transform:'none',translate:'none'});
    frame.append(copy);
    return copy;
  }
  // Predict the incoming edge before the first frame, including when Google
  // exposes only a selected date in the URL rather than date keys on cells.
  function forecast(days,anchor,dir){
    if(!days?.length || !Number.isFinite(anchor))return null;
    for(let back=0;back<days.length;back++){
      const start=anchor-back*DAY;
      if(!days.every((d,i)=>new Date(start+i*DAY).getUTCDate()===d))continue;
      const next=days.map((_,i)=>new Date(start+(i+7*dir)*DAY).getUTCDate());
      return {...monthSplit(next),days:next};
    }
    return null;
  }
  function monthChanged(before,after,dir){
    const isMain=(view,i)=>(i<view.at)===view.first;
    return isMain(before,dir>0?7:0)!==isMain(after,dir>0?0:7);
  }
  function mask(m,dir,rows,expected,staged) {
    const {box,head,step}=m;
    const panel=document.createElement('div'), bg=surface(m.grid);
    panel.setAttribute('data-ws-viewport','');
    panel.setAttribute('aria-hidden','true');
    const origin=getComputedStyle(m.grid);
    Object.assign(panel.style,{position:'fixed',left:box.left+'px',top:box.top+'px',width:box.width+'px',
      height:box.height+'px',overflow:'hidden',background:bg,zIndex:'2147483600',isolation:'isolate',
      borderRadius:origin.borderRadius,contain:'strict',pointerEvents:'auto',userSelect:'none'});
    const frame=(top,height)=>{
      const f=document.createElement('div');
      f.inert=true;
      Object.assign(f.style,{position:'absolute',overflow:'hidden',top:top+'px',height:height+'px',
        left:0,right:0,background:bg,pointerEvents:'none'});
      panel.append(f);
      return f;
    };
    const cap=updateRule(m);
    const old=frame(0,cap);
    old.setAttribute('data-ws-fixed','');
    old.style.zIndex='3';
    old.style.clipPath='inset(0)';
    copyGrid(m,old);
    // Keep the header in place. The scrolling part starts just below it.
    const track=frame(head,box.height-head);
    track.setAttribute('data-ws-track','');
    track.style.zIndex='1';
    track.style.clipPath='inset(0)';
    const strip=document.createElement('div');
    Object.assign(strip.style,{position:'absolute',inset:'0',willChange:'transform',pointerEvents:'none',background:bg});
    track.append(strip);
    const original=old.firstElementChild;
    const sheet=original.cloneNode(true);
    sheet.style.top=-head+'px';
    sheet.style.clipPath='inset('+head+'px 0 0 0)';
    strip.append(sheet);
    const edge=document.createElement('div');
    Object.assign(edge.style,{position:'absolute',overflow:'hidden',left:0,right:0,height:step+'px',
      top:(dir>0?box.height-head:-step)+'px',background:bg,zIndex:'2',clipPath:'inset(0)'});
    strip.append(edge);
    const edgeIndex=dir>0?rows-1:0;
    const before=expected && monthSplit(m.days);
    const flipped=expected && monthChanged(before,expected,dir);
    function incoming(n,dir,arrival){
      // On a single wheel step the whole destination already has its
      // final date colors. Slide it once, without re-tagging moving text.
      if(staged && arrival){
        edge.style.top=dir*step+'px';
        edge.style.height=box.height-head+'px';
        const destination=copyGrid(n,edge);
        destination.style.top=-n.head+'px';
        return;
      }
      if(arrival && (!expected || flipped))markDates(sheet,rows,arrival,dir,true);
      const incomingCopy=copyGrid(n,edge);
      incomingCopy.style.top=-(n.head+n.step*edgeIndex)+'px';
    }
    const stop=e=>{e.preventDefault();e.stopImmediatePropagation()};
    for(const evt of ['click','pointerdown','mousedown','dblclick','contextmenu'])panel.addEventListener(evt,stop,true);
    document.body.append(panel);
    return {panel,strip,incoming};
  }
  let pending=0, active=false, dragging=false, latest=0, overlay=null, epoch=0;
  const weeks=()=>+(norm(document.title).match(/([234])\s*(?:週間?|weeks?)/i)?.[1]||4);
  function clearLayer(){
    overlay?.panel.remove();overlay=null;
    document.documentElement?.removeAttribute('data-ws-move');
  }
  function abortMotion(){
    ++epoch;pending=0;clearLayer();
  }
  // Only the mini calendar used by a wheel step gets this styling. Let
  // Calendar keep its own selection, focus handling and month transition.
  let wheelGrid=null;
  function restoreMini(){
    wheelGrid?.removeAttribute?.('data-ws-mini-wheel');
    wheelGrid=null;
    document.documentElement?.removeAttribute('data-ws-wheel-nav');
  }
  function markMini(grid){
    if(!grid||wheelGrid===grid)return;
    restoreMini();
    wheelGrid=grid;
    grid.setAttribute('data-ws-mini-wheel','');
    document.documentElement?.setAttribute('data-ws-wheel-nav','');
  }
  function followMiniFocus(event){
    if(!wheelGrid||!active||!enabled||wheelGrid.contains(event.target))return;
    const grid=event.target.closest?.('[role=grid][aria-label],table[aria-label]');
    if(grid && grid.getBoundingClientRect().width<=420 && monthLabel(label(grid))!==null)
      markMini(grid);
  }
  // When the mini calendar swaps months, Calendar can transfer focus to
  // the first weekday (or its grid with an active descendant). Relinquish
  // that automatic focus only. Never touch editors, events or real input.
  function releaseWeekday(){
    if(!enabled||!wheelGrid)return;
    const el=document.activeElement;
    if(!el?.closest?.('main,[role=main]')||el.closest(edit+','+block))return;
    const header=el.closest('[role=columnheader]');
    const grid=el.matches('[role=grid]')?el:null;
    const id=grid?.getAttribute('aria-activedescendant');
    if(header || (grid && (!id || document.getElementById(id)?.closest('[role=columnheader]'))))
      el.blur();
  }
  addEventListener('focusin',()=>{
    if(enabled && wheelGrid)queueMicrotask(releaseWeekday);
  },true);
  for(const evt of ['pointerdown','keydown','pagehide'])addEventListener(evt,restoreMini,true);
  addEventListener('focusin',followMiniFocus,true);
  // Input is in fractional weeks. A wheel notch (about 100px on Windows) is
  // one week. macOS reports the same notch as a few px and a trackpad sends
  // a stream of small deltas, so the first event of a gesture, or a small
  // event that arrives on its own, also counts as one week. The rest of a
  // trackpad swipe then adds a week per 60px.
  let heading=0, lastStamp=-Infinity;
  function enqueue(dy,now,stamp=now) {
    const dir=Math.sign(dy), size=Math.abs(dy), gap=stamp-lastStamp;
    // Lifting the fingers can end a swipe with a few px the other way.
    if(heading && dir!==heading && gap<=250 && size<8)return;
    if((now-latest>160 && !active) || dir!==heading)pending=0;
    latest=now;heading=dir;lastStamp=stamp;
    let tick=size/60;
    if(size>=75)tick=Math.min(2,Math.round(size/100));
    else if(gap>160 || (gap>40 && size>=3.5))tick=1;
    pending=Math.max(-3,Math.min(3,pending+dir*tick));
  }
  function takeStep(){
    if(Math.abs(pending)<.65)return 0;
    const dir=Math.sign(pending);
    pending=dir*Math.max(0,Math.abs(pending)-1);
    return dir;
  }
  async function slide(main,dir,rows,swap,continuing=false,anchor) {
    const stamp=epoch,root=document.documentElement;
    const m=measure(main,rows);
    if(!root||!m)return swap();
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let layer;
    try{
      markDates(m.grid,rows,null,dir,m);
      const expected=m.days && !reduce ? forecast(m.days,anchor,dir) : null;
      const fast=()=>continuing || pending*dir>=.6;
      const staged=!reduce && !fast();
      layer=mask(m,dir,rows,expected,staged);
      overlay=layer;
      root.setAttribute('data-ws-move','');
      const start=performance.now();
      // Keep immediate previews for bursts.
      const preview=dir*m.step*.46;
      const first=reduce||staged?null:layer.strip.animate(
        [{transform:'translateY(0)'},{transform:'translateY('+(-preview)+'px)'}],
        {duration:38,easing:'cubic-bezier(.25,.15,.65,.7)',fill:'forwards'});
      // Calendar reuses the date positions and can clone their attributes
      // during navigation. The mask now owns the old view. Prepare the live
      // positions before Google changes their text, not a frame afterwards.
      if(expected)setDateTones(m.grid,m.labels,expected);
      const changed=await swap();
      if(!changed||stamp!==epoch)return false;
      let after=null, stable=0, previousX=fast()?m.box.left:NaN, arrival;
      for(let i=0;i<24;i++){
        if(stamp!==epoch || document.hidden)return false;
        finishSideways(main);
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(stamp!==epoch||!enabled)return false;
        const n=measure(main,rows);
        if(!n)continue;
        const x=n.box.left;
        stable=Math.abs(x-previousX)<.6 && Math.abs(x-m.box.left)<2?stable+1:0;
        previousX=x;after=n;
        if(stable>=1&&performance.now()-start>=(fast()?14:30)){
          // The new grid may still contain outgoing rows for a frame.
          // Color dates before cloning the new week when possible.
          arrival=markDates(n.grid,rows,null,dir,n,expected);
          const stale=expected && n.days && !arrival;
          if(arrival || performance.now()-start>=(staged||stale?130:80))break;
        }
      }
      if(!changed||!after||stamp!==epoch)return false;
      if(!reduce && (!staged || arrival)){
        const duration=staged?(fast()?62:96):(fast()?36:88);
        layer.incoming(after,dir,arrival);
        const distance=-dir*m.step;
        const current=staged?'none':getComputedStyle(layer.strip).transform;
        const from=current==='none'?'translateY(0)':current;
        first?.cancel();
        const run=layer.strip.animate([{transform:from},{transform:'translateY('+distance+'px)'}],
          {duration,easing:staged?'cubic-bezier(.32,.12,.27,1)':fast()?'cubic-bezier(.25,.3,.55,.92)':'cubic-bezier(.21,.33,.26,1)',fill:'forwards'});
        await Promise.race([run.finished.catch(()=>{}),delay(225)]);
      }
      // Let delayed cleanup in Calendar finish underneath the opaque panel.
      const wait=(reduce?100:fast()?56:96)-(performance.now()-start);
      if(wait>0)await delay(wait);
      // Calendar may replace the day headings after its first render.
      // Tint the actual destination under the mask before making it visible.
      if(staged && stamp===epoch && overlay===layer){
        let painted=null;
        for(let i=0;i<3 && !document.hidden && !fast();i++){
          const live=measure(main,rows);
          const ready=live && markDates(live.grid,rows,null,dir,live,expected);
          if(ready){
            updateRule(live);
            // A short-lived second grid can be painted on top of the
            // accessible one. It needs the same ink before the handoff.
            for(const grid of main.querySelectorAll?.('[role=grid]')||[]){
              if(grid!==live.grid && grid.offsetWidth>live.box.width*.65)
                markDates(grid,rows,null,dir,{},expected);
            }
            if(painted===live.grid)break;
            painted=live.grid;
          }else painted=null;
          await new Promise(resolve=>requestAnimationFrame(resolve));
          if(stamp!==epoch || overlay!==layer)return false;
        }
      }
      return true;
    }finally{
      if(layer && overlay===layer){
        clearLayer();
        refreshTones();
        queueTones();
      }
    }
  }

  async function move(main,dir,continuing) {
    const stamp=epoch;
    const r=route(); if(!r || unsafe())return;
    const start=firstDay(main), src=location.pathname;
    const target=(start??r.date)+dir*WEEK;
    let cal=mini(main);
    if(!cal)return hint('miniMissing');
    // Any date in the destination week selects the same native 4-week range.
    const find=()=>{for(let i=0;i<(start===null?1:7);i++) {
      const b=cal?.map.get(target+i*DAY); if(b)return b;
    }};
    let b=find();
    if(!b) {
      const old=cal.base, n=navButton(cal,target<old?-1:1,main);
      if(n) {
        n.click();
        for(let k=0;k<12;k++){
          await delay(35);
          if(stamp!==epoch||unsafe()||location.pathname!==src)return;
          cal=mini(main); if(cal && cal.base!==old)break;
        }
        b=find();
      }
    }
    if(!b || !b.isConnected)return hint('dateMissing');
    if(unsafe()||location.pathname!==src)return;
    const rows=+(norm(document.title).match(/([234])\s*(?:週間?|weeks?)/i)?.[1]||4);
    return slide(main,dir,rows,async ()=>{
    if(unsafe()||location.pathname!==src||!b.isConnected)return false;
    markMini(cal.grid);
    b.click();
    releaseWeekday();
    for(let k=0;k<16;k++){
      await delay(k===0?(continuing?8:16):32);
      if(stamp!==epoch||unsafe())return;
      if(!main.isConnected && location.pathname!==src)return true;
      const next=start===null?null:firstDay(main);
      if((start!==null && next===target)||(start===null && location.pathname!==src)){
        message?.remove();
        return true;
      }
      if(k>4 && location.pathname!==src)return true;
    }
    hint('moveFailed');
    return false;
    },continuing,start??r.date);
  }
  let lastStepTime=-Infinity,lastDirection=0;
  async function drain(main) {
    if(!enabled||active||dragging||unsafe())return;
    let dir=takeStep();
    if(!dir)return;
    active=true;
    const stamp=epoch;
    try{
      do{
        if(!main.isConnected)main=document.querySelector('main,[role=main]');
        if(!main||!route()||unsafe()||stamp!==epoch)break;
        const now=performance.now();
        const continuing=dir===lastDirection&&now-lastStepTime<185;
        lastStepTime=now;
        lastDirection=dir;
        if(!await move(main,dir,continuing)||stamp!==epoch){pending=0;break;}
        dir=takeStep();
      }while(dir && stamp===epoch && !dragging && !unsafe());
    }catch{
      pending=0;
      if(enabled&&stamp===epoch)hint('refreshFailed');
    }finally{active=false;clearLayer();}
  }
  addEventListener('dragstart',()=>{dragging=true;abortMotion()},true);
  for(const evt of ['dragend','drop','blur'])addEventListener(evt,()=>dragging=false,true);
  for(const evt of ['pagehide','resize','popstate'])addEventListener(evt,abortMotion,true);
  addEventListener('keydown',e=>{if(e.key==='Escape')abortMotion()},true);
  function handleWheel(e){
    if(!enabled)return;
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||dragging||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    const node=e.target;
    if(!(node instanceof Element)||node.closest(edit+','+block+',aside,.gcal-buffered-root'))return;
    const over=overlay?.panel.contains(node);
    const main=over?document.querySelector('main,[role=main]'):node.closest('main,[role=main]');
    if(!main||!route()||unsafe()||node.closest('aside,[role=complementary]'))return;
    for(let p=node;p&&p!==main&&!over;p=p.parentElement)
      if(p.scrollHeight>p.clientHeight+3 && /^(auto|scroll)$/.test(getComputedStyle(p).overflowY) && p.clientHeight<main.clientHeight*.8)return;
    if(e.cancelable!==false)e.preventDefault();
    e.stopImmediatePropagation();
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?120:1);
    enqueue(dy,performance.now(),e.timeStamp);
    void drain(main);
  }

  let enabled=false, observer=null;
  function setEnabled(on){
    if(on===enabled)return;
    enabled=on;
    if(on){
      addEventListener('wheel',handleWheel,{capture:true,passive:false});
      if(typeof MutationObserver!=='undefined')observeDates();
      return;
    }
    removeEventListener('wheel',handleWheel,true);
    observer?.disconnect();
    observer=null;
    for(const event of ['resize','pageshow','popstate'])removeEventListener(event,queueTones);
    if(toneFrame)cancelAnimationFrame(toneFrame);
    toneFrame=0;
    abortMotion();
    restoreMini();
    latest=0;
    lastStepTime=-Infinity;
    lastDirection=0;
    message?.remove();
    updateRule(null);
    clearTones(document);
  }
  if(typeof chrome!=='undefined' && chrome.storage?.local){
    let revision=0;
    const load=()=>{
      const at=++revision;
      chrome.storage.local.get({enabled:true}).then(result=>{
        if(revision===at)setEnabled(result.enabled!==false);
      }).catch(()=>{if(revision===at)setEnabled(false)});
    };
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area==='local'&&changes.enabled)load();
    });
    addEventListener('pageshow',e=>{if(e.persisted)load()});
    load();
  }else setEnabled(true);
})();
