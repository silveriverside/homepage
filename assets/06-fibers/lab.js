/* global THREE, FiberExperiment */
(function(root){
'use strict'
const $=id=>document.getElementById(id)
const attrs=['bend','friction','memory']
const set=(key,on)=>$(key).setAttribute('aria-pressed',on)
function range(el,v){
  el.value=v
  el.style.setProperty('--fill',((v-el.min)*100/(el.max-el.min))+'%')
}
class Lab{
  constructor(api){
    this.api=api;this.open=false;this.dots=false
    this.speed=1;this.point=new THREE.Vector3()
    $('labToggle').onclick=()=>this.toggle(!this.open)
    $('labClose').onclick=()=>this.toggle(false)
    $('cycle').onclick=()=>this.run()
    $('original').onclick=()=>this.restore()
    $('csv').onclick=()=>{
      this.session.measure()
      const a=document.createElement('a')
      a.download=this.api.studio.form.id+'-'+this.session.sim.steps+'.csv'
      a.href=URL.createObjectURL(new Blob([this.session.csv()],{type:'text/csv;charset=utf-8'}))
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    }
    $('labHelp').onclick=()=>{
      $('instructions').showModal()
      $('labHelpTitle').scrollIntoView({block:'start'})
    }
    $('speed').onchange=e=>this.speed=+e.target.value
    $('pins').onclick=()=>{this.dots=!this.dots;this.supports()}
    $('tick').onclick=()=>{
      const s=this.api.studio.sim
      if(this.session.mode==='done')this.session.cancel()
      this.api.freeze(true)
      s.acc=0;s.wake();this.session.step()
      this.session.measure()
      this.api.studio.render(true);this.refresh()
    }
    for(const k of attrs){
      $(k).oninput=e=>{
        this.api.studio.sim.tune({[k]:+e.target.value*.01})
        this.sync()
        if(k==='memory')this.api.studio.setView()
        this.api.invalidate()
      }
    }
  }
  use(){
    const s=this.api.studio.sim
    this.session=new FiberExperiment.Experiment(s)
    this.from=-1
    this.dots=false
    $('infoN').textContent=s.n+' 节点 · '+s.ends.length+' 处约束'
    $('supports').setAttribute('hidden','')
    set('pins',false)
    this.sync()
    if(this.open)this.refresh()
  }
  sync(){
    const p=this.api.studio.sim.material
    for(const k of attrs){
      const el=$(k),v=Math.round(p[k]*100)
      range(el,v)
      el.nextElementSibling.textContent=k==='memory'?v+'%':(v/100).toFixed(2)+(k==='bend'?'×':'')
    }
  }
  toggle(value){
    if(this.open===value)return
    this.open=value
    if(value&&this.api.tracing())this.api.setTrace(false)
    set('labToggle',value)
    $('lab').hidden=!value
    document.body.classList.toggle('lab-open',value)
    if(value){
      this.session.reset()
      this.from=-1
      this.refresh()
    }else{
      if(this.session.mode==='run'){
        this.cancel()
        this.api.studio.sim.setLoad(0,0)
        range($('load'),0);$('power').textContent='0%'
      }else this.cancel()
      $('supports').setAttribute('hidden','')
      $('speed').value='1';this.speed=1
    }
    this.api.resize()
  }
  restore(){
    const s=this.api.studio.sim
    s.tune(s.defaults)
    this.speed=1;$('speed').value='1'
    this.api.reset()
    this.sync()
  }
  run(){
    this.api.clearPointers()
    this.session.start()
    $('gravity').setAttribute('aria-checked','false')
    this.api.studio.fibers.update()
    this.api.studio.shadowsDirty=true
    this.from=-1;this.refresh()
    this.api.freeze(false);this.api.mark()
  }
  cancel(){
    this.session?.cancel()
    $('cycle').textContent='拉放一次'
  }
  advance(dt){
    const s=this.api.studio.sim
    if(!this.open)return s.advance(dt)
    const before=this.session.mode
    const moved=s.advance(Math.min(dt,1/22)*this.speed,this.session)
    if(before==='run'&&this.session.mode==='done')this.api.freeze(true)
    return moved
  }
  supports(){
    const stage=this.api.studio,el=$('supports')
    el.toggleAttribute('hidden',!this.open||!this.dots)
    set('pins',this.dots)
    if(el.hasAttribute('hidden'))return
    const sim=stage.sim
    const r=Math.max(2,Math.min(5,stage.pp*stage.unit*.45))
    let path=''
    for(const k of sim.ends){
      const [x,y]=stage.project(this.point.fromArray(sim.p,3*k))
      if(x<0||x>stage.w||y<0||y>stage.h)continue
      path+='M'+(x-r).toFixed(2)+' '+y.toFixed(2)+'a'+r+' '+r+' 0 1 0 '+(r*2)+' 0a'+r+' '+r+' 0 1 0 -'+(r*2)+' 0z'
    }
    el.firstElementChild.setAttribute('d',path)
  }
  refresh(){
    if(!this.open)return
    this.supports()
    const e=this.session,a=e.history,p=e.reading
    if(e.mode!=='idle'){
      const v=Math.round(e.sim.strength*100)
      range($('load'),v);$('power').textContent=v+'%'
      $('cycle').textContent=e.mode==='done'?'再拉放一次':'重新开始'
    }
    const n=p.step
    if(this.from===n&&this.lastMode===e.mode)return
    this.from=n;this.lastMode=e.mode
    const phase=e.mode==='idle'?'':e.mode==='done'?'完成':n<60?'加载':n<144?'保持':n<204?'卸载':'松开'
    $('delta').textContent=p.shift.toFixed(2)+' d'
    $('phase').textContent=phase+' '+(n/120).toFixed(2)+' s'
    const max=a.reduce((q,v)=>Math.max(q,v.shift),0),bound=Math.max(.05,Math.ceil(max*20)/20)
    $('peakD').textContent='峰值 '+max.toFixed(2)+' d'
    const start=Math.max(0,n-360),x=k=>((k-start)*300/360).toFixed(2)
    let path='',area='M'+x(a[0].step)+' 62'
    for(const h of a){
      const ix=x(h.step)
      area+='L'+ix+' '+(62-60*h.drive).toFixed(2)
      path+=(path?'L':'M')+ix+' '+(62-60*h.shift/bound).toFixed(2)
    }
    $('response').setAttribute('d',path)
    $('signal').setAttribute('d',area+'L'+x(n)+' 62Z')
  }
}
root.FiberLab=Lab
})(globalThis)
