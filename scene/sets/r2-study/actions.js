// 在原件里，抓取、转动、灼烧、折叠都由它自己接管。每次退出拆掉子页，恢复父镜头和焦点。
import { future } from './future.js';
import { openGlass } from './peephole.js';

// 退回父镜头时只取物件朝向和刻度。信纸、原件和问句的内容都不读，不留存输入框的文字。
function mark(kind,view){
  if(kind==='turtle'){
    const state=view?.__shell?.state();
    if(state)return {face:state.flip,cracks:state.cracks,tilt:state.yaw};
  }
  if(kind==='quantum'){
    const state=view?.__qf?.info();
    if(state)return {mass:state.m2,real:state.mode==='real'};
  }
  return null;
}


// 只在退出的那一帧，取量子场自己的 WebGL 表面。不取控件、不取龟甲，也不发请求或写入存储。
// 某些设备关掉了缓冲保留。在原件自己的下一次帧回调之后取，若没能取得可见像素，保留原件小像。
function surface(view) {
  const source=view?.document.getElementById('gl');
  if(!source?.width||!source.height)return null;
  const width=Math.min(source.width,source.height);
  const size=Math.min(768,width);
  const frame=document.createElement('canvas');
  frame.width=frame.height=size;
  const g=frame.getContext('2d');
  if(!g)return null;
  g.drawImage(source,.5*(source.width-width),.5*(source.height-width),width,width,0,0,size,size);
  const sample=g.getImageData(0,(size/2)|0,size,1).data;
  for(let i=0;i<sample.length;i+=16){
    if(sample[i]+sample[i+1]+sample[i+2]>59)return frame;
  }
  return null;
}

const works={
  turtle:['龟甲占卜','03-turtle-shell/index.html?embed=1','__shell'],
  quantum:['量子场','04-quantum-field/index.html?ui=1','__qf'],
  crane:['一张纸','12-paper-crane/index.html','__paperCrane'],
};

export function roomActions(ctx,advance,post,read,remember,relay) {
  const { canvas, story }=ctx;
  const abort=new AbortController(),signal=abort.signal;
  const q=id=>document.querySelector(id);
  const actions=q('#actions'),reader=q('#reader'),back=reader.querySelector('button');
  const station=q('#station'),input=q('#sentence'),next=q('#advance'),write=q('#write');
  const entries=[...actions.querySelectorAll('[data-piece]')];
  let showing='',trigger,session,glass=null,closing=false;
  const entry=kind=>entries.find(btn=>btn.dataset.piece===kind);

  const paper=future(ctx,signal,finish,relay);
  function hold(value) {
    if(value) trigger=document.activeElement;
    actions.hidden=canvas.inert=value;
    ctx.hold(value);
    if(!value){
      const el=trigger && !trigger.hidden && trigger!==document.body ? trigger : canvas;
      el.focus({preventScroll:true});
      trigger=null;
    }
  }
  function finish() {
    if(!showing) return;
    session.abort();
    if(showing==='future')paper.clear();
    input.value='';
    delete reader.dataset.pieceName;
    reader.querySelector('.port')?.remove();
    reader.classList.remove('ready','opening','folding');
    reader.removeAttribute('style');
    reader.hidden=station.hidden=true;
    closing=false;
    glass=null;
    showing='';
    hold(false);
    ctx.redraw();
  }
  function close() {
    if(!showing||closing)return;
    if(showing==='future'){paper.back();return;}
    closing=true;
    if(!glass){finish();return;}
    const child=reader.querySelector('iframe');
    if(!reader.classList.contains('ready')||showing==='crane'||!child){
      glass.fold(finish);return;
    }
    const view=child.contentWindow;
    const state=mark(showing,view);
    child.inert=true;
    const {signal}=session;
    let ended=false;
    const returnHome=(take=false)=>{
      if(ended||signal.aborted)return;
      ended=true;
      let shot=null;
      if(take) {
        try {shot=surface(view);}catch{/* 受限的画布仍沿用小像。 */}
      }
      try {
        if(state)remember(showing,state,shot);
        ctx.refresh();
      } finally {glass.fold(finish);}
    };
    if(showing==='quantum' && view && !document.hidden && state) {
      // 即使原作暂停、切到后台或帧率很低，仍能退出。
      view.requestAnimationFrame(()=>returnHome(true));
      const timeout=setTimeout(returnHome,129);
      signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
    } else returnHome();
  }
  function escape(e) {
    if(!showing||closing||e.key!=='Escape'||e.isComposing||e.repeat) return;
    // 折纸台的说明、参数与原纸都有自己的对话框。第一下 Esc 先交还原件。
    if(e.target?.ownerDocument?.querySelector('dialog[open]'))return;
    e.preventDefault();e.stopImmediatePropagation();close();
  }
  function open(kind) {
    if(showing)return;
    if(kind==='future'){
      if(entry('future').hidden)return;
      hold(true);trigger=entry('future');
      session=new AbortController();showing=kind;
      ctx.audio?.action('leaf');paper.take();return;
    }
    if(!Object.hasOwn(works,kind))return;
    const btn=entry(kind);
    const {left,top,width,height}=btn.getBoundingClientRect();
    if(btn.hidden||!width||!height)return;
    const origin={
      x:(left+width*.5)/innerWidth,y:(top+height*.5)/innerHeight,
      r:Math.min(width,height)*.438/Math.min(innerWidth,innerHeight)
    };
    hold(true);
    trigger=btn;
    showing=kind;
    const local=window.__CHENG_ASSETS?.[kind];
    const [title,path,key]=works[kind];
    reader.dataset.pieceName=kind;
    reader.setAttribute('aria-label',title);
    session=new AbortController();
    const {signal}=session;
    const child=document.createElement('iframe');
    const port=document.createElement('div');
    port.className='port';
    child.title=title;
    child.inert=true;
    glass=openGlass(reader,port,child,origin,signal);
    child.addEventListener('load',()=>{
      if(signal.aborted) return;
      const doc=child.contentDocument;
      if(doc?.URL==='about:blank') return;
      const view=doc?.defaultView;
      view?.addEventListener('keydown',escape,{capture:true,signal});
      const start=performance.now();
      function firstFrame(){
        if(signal.aborted) return;
        if(key&&!view?.[key]?.ready && performance.now()-start<4500) requestAnimationFrame(firstFrame);
        else {
          if(view?.[key]?.ready)story.visited.add(kind);
          glass.reveal();
        }
      }
      requestAnimationFrame(firstFrame);
    },{signal});
    if(local) child.srcdoc=local;
    else child.src='../assets/'+path;
    reader.hidden=false;
    port.append(child);
    reader.append(port);
    back.focus({preventScroll:true});
  }
  function letter() {
    if(showing) return;
    hold(true);
    session=new AbortController();showing='letter';
    station.hidden=false;input.focus({preventScroll:true});
  }
  function submit(e) {
    e.preventDefault();
    const words=input.value.trim();
    if(words) post(/^别那么阴沉。?$/.test(words)?'sg':'beta');
    close();
  }
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal});
  // 书信拿在手上时，Tab 只在纸面和它的按钮之间移动。交给原作的按键仍由原作处理。
  listen(window,'keydown',e=>{
    if((showing!=='future'&&showing!=='letter')||e.key!=='Tab')return;
    const panel=showing==='future'?q('#future'):station;
    const stops=[...panel.querySelectorAll('button,input,textarea')].filter(el=>!el.hidden&&!el.disabled);
    if(!stops.length)return;
    const first=stops[0],last=stops.at(-1);
    if(e.shiftKey&&document.activeElement===first || !e.shiftKey&&document.activeElement===last){
      e.preventDefault();(e.shiftKey?last:first).focus();
    }
  });
  window.addEventListener('keydown',escape,{capture:true,signal});
  listen(back,'click',close);
  listen(write,'click',letter);
  listen(q('#letter'),'submit',submit);
  listen(q('#unsent'),'click',close);
  listen(next,'click',()=>{canvas.focus({preventScroll:true});advance();});
  for(const b of entries) listen(b,'click',()=>b.dataset.piece==='note'?read():open(b.dataset.piece));
  return {
    open,letter,peek:paper.peek,
    show(place,ready,token,seal,fold,reading){
      const auto=story.tour||story.seeking;
      next.hidden=!ready||auto||place==='coin'||(place==='book'&&fold>.01);
      write.hidden=place!=='film'||auto||!ready;
      for(const btn of entries) {
        const k=btn.dataset.piece;
        if(k==='note'){
          btn.hidden=place!=='book'||!ready||auto;
          if(!btn.hidden){
            btn.setAttribute('aria-pressed',String(reading));
            btn.setAttribute('aria-label',reading?'收起写有「别那么阴沉。」的纸条':'拆开夹在书里的信');
            btn.style.transform='translate('+((1+seal[0])*innerWidth*.5)+'px,'+((1-seal[1])*innerHeight*.5)+'px) translate(-50%,-50%)';
          }
        } else if(k==='crane' && place==='book' && fold<.01 && ready && !auto){
          const [x,y,z]=token;
          const w=Math.max(46,Math.abs(x-z)*innerWidth);
          btn.style.width=w+'px';btn.style.height=w*.8+'px';
          btn.style.transform='translate('+((1+x)*innerWidth*.5)+'px,'+((1-y)*innerHeight*.5)+'px) translate(-50%,-50%)';
          btn.hidden=false;
        } else if(k==='crane'||place!=='cabinet'||auto) btn.hidden=true;
      }
    },
    dispose(){
      finish();
      abort.abort();
      for(const b of entries) b.hidden=true;
      write.hidden=next.hidden=true;
    }
  };
}
