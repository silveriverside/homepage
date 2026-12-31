// 在原件里，抓取、转动、灼烧、折叠都由它自己接管。每次退出拆掉子页，恢复父镜头和焦点。
const works={
  turtle:['龟甲占卜','03-turtle-shell/index.html?embed=1','__shell'],
  quantum:['量子场','04-quantum-field/index.html?ui=1','__qf'],
  crane:['一张纸','12-paper-crane/index.html','__paperCrane'],
};

export function roomActions(ctx,advance,post,read) {
  const { canvas, story }=ctx;
  const abort=new AbortController(),signal=abort.signal;
  const q=id=>document.querySelector(id);
  const actions=q('#actions'),reader=q('#reader'),back=reader.querySelector('button');
  const station=q('#station'),input=q('#sentence'),next=q('#advance'),write=q('#write');
  const entries=[...actions.querySelectorAll('[data-piece]')];
  let showing='',trigger,session;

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
  function close() {
    if(!showing) return;
    session.abort();
    input.value='';
    delete reader.dataset.pieceName;
    reader.querySelector('iframe')?.remove();
    reader.classList.remove('ready');
    reader.hidden=station.hidden=true;
    showing='';
    hold(false);
  }
  function escape(e) {
    if(!showing||e.key!=='Escape'||e.isComposing||e.repeat) return;
    // 折纸台的说明、参数与原纸都有自己的对话框。第一下 Esc 先交还原件。
    if(e.target?.ownerDocument?.querySelector('dialog[open]'))return;
    e.preventDefault();e.stopImmediatePropagation();close();
  }
  function open(kind) {
    if(showing || !Object.hasOwn(works,kind)) return;
    hold(true);
    showing=kind;
    const local=window.__CHENG_ASSETS?.[kind];
    const [title,path,key]=works[kind];
    reader.dataset.pieceName=kind;
    reader.setAttribute('aria-label',title);
    story.visited.add(kind);
    session=new AbortController();
    const {signal}=session;
    const child=document.createElement('iframe');
    child.title=title;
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
        else reader.classList.add('ready');
      }
      requestAnimationFrame(firstFrame);
    },{signal});
    if(local) child.srcdoc=local;
    else child.src='../assets/'+path;
    reader.hidden=false;
    reader.append(child);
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
    ctx.redraw();
  }
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal});
  window.addEventListener('keydown',escape,{capture:true,signal});
  listen(back,'click',close);
  listen(write,'click',letter);
  listen(q('#letter'),'submit',submit);
  listen(q('#unsent'),'click',close);
  listen(next,'click',()=>{canvas.focus({preventScroll:true});advance();});
  for(const b of entries) listen(b,'click',()=>b.dataset.piece==='note'?read():open(b.dataset.piece));
  return {
    open,letter,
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
      close();
      abort.abort();
      for(const b of entries) b.hidden=true;
      write.hidden=next.hidden=true;
    }
  };
}
