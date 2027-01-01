// 碎纸留给未来。使用者主动收好才存。只读写这一项，不把正文放进画面状态、测试日志或地址。
import { random, TAU } from '../../lib/geometry.js';

const key='homepage.cheng.future.v1';
function read() {
  try {return localStorage.getItem(key);}
  catch {return undefined;}
}

// 仅在拿起碎纸时画出折痕与指印。离线也用同一张纸。
function fibre(){
  const canvas=document.createElement('canvas');
  canvas.width=964;canvas.height=820;
  const c=canvas.getContext('2d'),rng=random(34831);
  const base=c.createLinearGradient(0,29,964,-6);
  for(const [p,color] of [[0,'#cc9659'],[.14,'#f6d498'],[.472,'#f8dfaf'],[.499,'#e4bf8d'],[.502,'#ffedbe'],
    [.54,'#f8d999'],[.82,'#fff2c8'],[1,'#ddb271']])base.addColorStop(p,color);
  c.fillStyle=base;c.fillRect(0,0,964,820);
  c.strokeStyle='#4b344618';c.lineWidth=1.8;
  for(let i=0;i<17;i++){
    c.beginPath();c.ellipse(89,-342,250+15*i,420+i*7,.263,0,TAU);c.stroke();
  }
  for(let i=0;i<73;i++){
    const a=TAU*i/141,co=Math.cos(a),si=Math.sin(a),r=i%4?507:532;
    c.beginPath();c.moveTo(44+497*co,-363+497*si);c.lineTo(44+r*co,-363+r*si);c.stroke();
  }
  for(let i=0;i<37780;i++){
    const x=rng()*964,y=rng()*820;
    c.fillStyle=rng()>.52?'#7e382313':'#fffde337';c.fillRect(x,y,1+rng()*4,1+rng()*.77);
  }
  for(let i=0;i<630;i++){
    c.strokeStyle=i%2?'#42182412':'#ffeeac4d';c.lineWidth=.55+rng();
    c.beginPath();
    const x=rng()*964,y=rng()*820;
    c.moveTo(x,y);c.quadraticCurveTo(x+3,y+5*rng(),x+rng()*19,y+rng()*14-7);c.stroke();
  }
  for(const r of [73,78,79,83,89]){
    c.lineWidth=rng()*3;c.beginPath();c.arc(820,810,r,0,TAU);c.strokeStyle='#af673828';c.stroke();
  }
  return 'url('+canvas.toDataURL('image/jpeg',.89)+')';
}

export function future(ctx,signal,finish,relay){
  const q=id=>document.getElementById(id);
  const page=q('future'),form=q('slip'),words=q('tomorrow'),keep=q('keepSlip');
  const edit=q('editSlip'),erase=q('eraseSlip'),leave=q('returnSlip'),note=q('paperState');
  const button=document.querySelector('[data-piece=future]');
  let initial=null,mode='',ready=false;
  const tell=(saved,changed=false)=>{
    button.setAttribute('aria-label',saved?'读留在这里的碎纸':'用铅笔给未来的人留一句话');
    relay(saved,changed);
  };
  function peek(){
    if(ctx.story.tour||ctx.story.seeking)return;
    tell(!!read());
  }
  function dirty(){return words.value!==(initial??'');}
  function valid(){
    keep.disabled=mode!=='write'||!dirty()||!words.value.trim();
  }
  function show(next,msg=''){
    mode=next;form.dataset.mode=mode;
    note.textContent=msg;
    edit.hidden=mode!=='read';
    erase.hidden=!['read','erase','discard'].includes(mode);
    keep.hidden=mode!=='write';
    erase.textContent=mode==='discard'?'舍弃草稿':mode==='erase'?'确认擦掉':'擦掉';
    keep.textContent=initial?'换成这句':'收好';
    leave.textContent=mode==='erase'?'保留':mode==='discard'?'继续写':'放回去';
    words.readOnly=mode!=='write';
    valid();
    const target=['read','write'].includes(mode)?words:leave;
    target.focus({preventScroll:true});
  }
  function take(){
    initial=read();
    if(!ready){form.style.setProperty('--fibre',fibre());ready=true;}
    page.hidden=false;
    page.scrollTop=0;words.value=initial??'';words.scrollTop=0;
    show(initial?'read':'write',initial===undefined?'浏览器暂时不允许保存。可以写，离开前请自己抄一份。':'');
  }
  function clear(){
    page.hidden=true;
    initial=null;words.value='';note.textContent='';mode='';
  }
  function back(){
    if(mode==='erase'){show('read');return;}
    if(mode==='discard'){show('write');return;}
    if(mode==='write'&&dirty()){
      show('discard',initial?'原来的字还在。放弃刚才的改动吗？':'还没收好。舍弃刚写的字吗？');
      return;
    }
    finish();
  }
  function commit(remove=false){
    const now=read();
    if(now===undefined||initial===undefined){
      note.textContent='浏览器不允许存取。请先复制想留下的字。';return;
    }
    if(now!==initial){
      note.textContent='另一页已经动过这张纸。请先复制想留下的字，再重新取出。';return;
    }
    const content=remove?null:words.value;
    try{
      if(remove)localStorage.removeItem(key);
      else localStorage.setItem(key,content);
      if(read()!==content)throw Error();
    }catch{
      note.textContent=remove?'没能擦掉，原件请重新查看。':'没能收好。字还在这里，请先复制一份。';return;
    }
    tell(!remove,true);
    if(!remove)ctx.story.visited.add('future');
    ctx.audio?.action('leaf');
    finish();
  }
  const on=(node,type,fn)=>node.addEventListener(type,fn,{signal});
  on(leave,'click',back);
  on(edit,'click',()=>{show('write');words.setSelectionRange(words.value.length,words.value.length);});
  on(erase,'click',()=>{
    if(mode==='discard'){finish();return;}
    if(mode==='erase'){commit(true);return;}
    if(mode==='read')show('erase','擦掉后，这个浏览器里也没有这句话了。');
  });
  on(words,'input',valid);
  on(form,'submit',e=>{
    e.preventDefault();
    if(mode==='write'&&!keep.disabled)commit();
  });
  on(form,'keydown',e=>{
    if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&mode==='write'){
      e.preventDefault();
      if(!keep.disabled)form.requestSubmit(keep);
    }
  });
  on(window,'storage',e=>{
    if((e.key===key||e.key===null)&&!button.hidden&&page.hidden){
      peek();ctx.redraw();
    }
  });
  return {peek,take,back,clear};
}
