// 等观众点一下才建立声场。本地拟音只在动作发生时取用，不采集输入设备。
// 频率与振幅包络沿用澄的 Web Audio 试片，声音服从步伐，走到白光时让出静默。
const sourceURL=()=>window.__CHENG_SOUND??new URL('./foley/touch.mp3',import.meta.url).href;
export async function loadSamples(context) {
  const response=await fetch(sourceURL());
  if(!response.ok) throw Error('拟音文件未能载入');
  return context.decodeAudioData(await response.arrayBuffer());
}

export function soundscape(context) {
  const master=context.createGain(),air=context.createGain(),noise=context.createBuffer(1,context.sampleRate*6,context.sampleRate);
  const wind=context.createBiquadFilter(),current=context.createBufferSource();
  let seed=3381,clips=null;
  const pcm=noise.getChannelData(0);
  for(let i=0;i<pcm.length;i++) {
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    pcm[i]=(seed/4294967296-.5)*.89;
  }
  current.buffer=noise;current.loop=true;
  wind.type='lowpass';wind.frequency.value=526;
  master.gain.value=0;air.gain.value=.093;
  current.connect(wind).connect(air).connect(master).connect(context.destination);
  current.start();
  function gate(on,t=context.currentTime) {
    master.gain.setTargetAtTime(on?.74:0,t,.044);
  }
  function route(node,t,length,volume,attack=.018,pan=0) {
    const env=context.createGain(),p=context.createStereoPanner();
    p.pan.value=pan;
    env.gain.setValueAtTime(.00001,t);
    env.gain.exponentialRampToValueAtTime(volume,t+attack);
    env.gain.exponentialRampToValueAtTime(.00001,t+length);
    node.connect(env).connect(p).connect(master);
  }
  function tone(t,hz,duration,power,decay=1,pan=0) {
    const osc=context.createOscillator();osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(hz*decay,t+duration);
    route(osc,t,duration,power,.007,pan);osc.start(t);osc.stop(t+duration);
  }
  function swish(t,hz,duration,power,pan=0) {
    const filter=context.createBiquadFilter();filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.65;
    const src=context.createBufferSource();src.buffer=noise;
    src.connect(filter);route(filter,t,duration,power,duration*.29,pan);
    src.start(t);src.stop(t+duration);
  }
  function sample(t,offset,length,volume,pan=0,rate=1) {
    if(!clips) return;
    const src=context.createBufferSource(),gain=context.createGain(),position=context.createStereoPanner();
    src.buffer=clips;src.playbackRate.value=rate;
    position.pan.value=pan;
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(volume,t+.026);
    gain.gain.setValueAtTime(volume,t+length*.66/rate);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length/rate);
    src.connect(gain).connect(position).connect(master);
    src.start(t,offset,length);
  }
  let previous=-1,chapter='',zone='',count=0,steps=0,hits=0,drops=0,nextDrop=0;
  function action(what,t=context.currentTime,pitch=0) {
    if(what==='post') {
      swish(t,876,.49,.18);tone(t+.24,1477,.4,.04,.89);
    } else if(what==='bronze'||what==='lamp') {
      tone(t,1183,.61,.037);tone(t+.003,2412,.33,.016,.98);
      swish(t,3590,.09,.12);
    } else if(what==='key') {
      // 只响访客按下的一颗键。音量随弦上各分音的衰退而变。
      const hz=130.8128*2**(pitch/12);
      tone(t,hz,2.35,.072);tone(t,hz*2.003,1.65,.027);tone(t,hz*3.009,.83,.009);
      swish(t,361,.138,.14);
    } else if(what==='leaf'){
      sample(t,.021,.72,.51,-.34,1.08);
    } else if(what==='wing'){
      swish(t,2110,.131,.093,.14);swish(t+.073,1277,.169,.059,.4);
    } else if(what==='water'){
      tone(t,394,.17,.043,2.08);swish(t,1500,.32,.106);
    }
  }
  function follow(t,s) {
    const {place,progress,emergence=0,world,side=0,strokes=0,pace=0,roll=0}=s;
    if(chapter!==place){chapter=place;previous=-1;hits=0;steps=0;count=0;drops=0;nextDrop=0;}
    const here=at=>previous<at&&progress>=at&&progress-at<.31;
    const inside=['book','cabinet','film','coin'].includes(place);
    const hall=place==='passage',late=hall&&progress>4.41&&world!=='sg';
    const silence=hall&&progress>8.55&&progress<11.32;
    const dream=place==='dream'&&!s.leaving;
    const deep=dream&&((progress>5.44&&progress<11.96)||(progress>17.52&&progress<20.59));
    const hush=dream&&progress>20.32&&progress<27.58;
    const mood=place==='lake'&&s.lean>.28?'below':deep?'water':hush?'study':silence?'quiet':hall&&progress>11.32?'sun':late?'door':inside?'study':hall?'stone':'wind';
    if(mood!==zone) {
      zone=mood;
      const [gain,hz]=({below:[.141,218],water:[.164,149],quiet:[0,47],sun:[.116,970],door:[.13,173],stone:[.07,247],study:[.037,361],wind:[.1,633]})[mood];
      air.gain.setTargetAtTime(gain,t,silence?.063:.38);
      wind.frequency.setTargetAtTime(hz,t,.31);
    }
    if(place==='lake'){
      if(here(.51)||here(5.7)) sample(t,2.66,4.92,.64,-.38,1.03);
      if(strokes>count+6) {action('water',t);count=strokes;}
      if(emergence>.15&&emergence<.5&&!hits) {
        swish(t,421,2.87,.27);swish(t+.61,166,2.82,.36);
        hits=1;
      }
      // 只挑错开的几颗水珠。其余的声音已经藏在一整片水落下去的底声里。
      if(s.strikes>drops&&s.strikes<=35&&emergence>=nextDrop) {
        const pan=Math.tanh(.26*s.knock);
        const phase=.5+.5*Math.cos(71.1*s.strikes);
        swish(t,918+341*phase,.24,.114,pan);
        tone(t,339+138*phase,.104,.018,1.91,pan);
        drops=s.strikes;
        nextDrop=emergence+.158+.166*phase;
      }
      if(emergence>2.56&&hits===1){
        swish(t,196,3.47,.44,.51*roll);swish(t+.27,1032,2.44,.19,.72*roll);
        swish(t+.51,323,2.01,.32,-.39*roll);
        for(let j=0;j<4;j++)sample(t+j*.28,7.66+j*.99,.94,.41,(1.5-j)*.37*roll,.86+j*.1);
        hits=2;
      }
    } else if(place==='flight') {
      if(here(2.17)||here(7.15)||here(11.81))swish(t,625,2.43,.19,.11);
      if(here(5.91))swish(t,383,3.33,.25,.34);
      if(here(14.33))action('lamp',t);
      if(here(16.94))sample(t,.29,.53,.48,.25,1.63);
    } else if(dream&&!s.paused){
      // 水面遮去高处的风。选边只让最后一滴从左或右落进来。
      if(here(1.93))swish(t,1731,1.24,.119,.2);
      if(here(5.68))swish(t,241,1.9,.205,-.37);
      if(here(7.89)||here(9.52))swish(t,366,.57,.173,.57);
      if(here(11.92)){swish(t,516,1.61,.26,-.18);swish(t+.12,1245,.614,.116);}
      if(here(16.68)){
        const dir=s.choice==='hui'?.56:-.56;
        swish(t,911,.43,.156,dir);
        tone(t+.043,496,.122,.019,1.92,dir);
      }
      if(here(17.76))swish(t,156,1.31,.23);
      // 竹片相互擦过。第一次落脚轻，离开时翅膀几乎就贴在耳边。
      if(here(20.89)){sample(t,1.57,.42,.097,-.46,.81);swish(t+.17,715,.722,.143,.36);}
      if(here(22.83)||here(24.32))swish(t,1712,.217,.042,.371);
      if(here(25.31))swish(t,3450,.147,.051,.286);
      if(here(27.42)||here(27.877)||here(28.29))action('wing',t);
      if(here(29.39))swish(t,1262,.42,.074,-.12);
    } else if(place==='book'){
      if(here(.47))sample(t,0,1.25,1,.22,.79);
      if(s.auto&&(here(3.95)||here(7.61)))action('leaf',t);
    } else if(place==='cabinet'){
      if(here(.33))sample(t,1.26,1.4,.93,-.19,.74);
    } else if(place==='film'){
      if(here(.32))sample(t,2.66,3.99,.53,-.43,1.19);
      if(here(1.21))swish(t,525,4.48,.31);
      if(s.strikes>hits){hits=s.strikes;action('key',t,s.pitch);}
    } else if(place==='coin'){
      for(const [at,j,k] of s.impacts) if(here(at)){
        tone(t,875+j*162+k*96,.52/(1+k*.48),.057*.46**k,.85,.53*(j-1));
        if(!k)swish(t,2280,.204,.18);
      }
      for(const [k,d] of s.ticks.entries()) if(here(s.landed+d)){
        tone(t,1178+d*673,.16/(1+.21*k),.057*.72**k,.82);
      }
      if(here(8.12))swish(t,side<0?620:190,2.3,.19);
    } else if(hall){
      if(pace>steps&&progress<6.89) {
        if(pace%2===0)sample(t,7.73+(pace/2%5)*.99,.9,.44,(pace%4?.22:-.23),.95+(pace%5)*.042);
        steps=pace;
      }
      if(here(6.58)){swish(t,162,.94,.18);tone(t,109,.9,.036,.63);}
      if(world!=='sg') {
        // 第一次推挤先听见栓，第二次门环撞回铜座。走慢或停住时不会重复。
        if(here(6.81)){tone(t,173,.19,.054,.46,.42);swish(t,1510,.14,.16,.44);}
        if(here(7.344)){swish(t,181,.43,.23,-.26);tone(t,89,.65,.069,.72,-.3);}
        for(const [at,side] of [[7.533,.46],[7.606,-.49]])if(here(at)){
          swish(t,3161,.091,.193,side);tone(t,1334,.22,.023,.99,side);tone(t,644,.218,.036,.97,side);
        }
      }
      if(world!=='sg'&&here(8.11)){tone(t,132,.48,.13,.31);swish(t,1011,.42,.36);}
      if(here(11.53))swish(t,826,3.41,.142);
      if(here(17.78)||here(22.81))sample(t,2.66,4.95,.8,.15,.84);
    }
    previous=progress;
  }
  return {gate,follow,action,load:buffer=>{clips=buffer;}};
}

export function createSound(button) {
  let context,bed,on=false,away=false,loaded=false;
  function paint(){
    button.setAttribute('aria-pressed',String(on));
    button.title=on?'静音':'听风声';
    button.setAttribute('aria-label',button.title);
  }
  function cover(value) {
    away=value;
    bed?.gate(on&&!value);
  }
  button.addEventListener('click',async()=>{
    if(!context){
      context=new AudioContext();
      bed=soundscape(context);
      loadSamples(context).then(buffer=>{bed.load(buffer);loaded=true;})
        .catch(()=>console.warn('未能载入拟音，只播放合成声'));
    }
    on=!on;
    if(on&&context.state!=='running')await context.resume();
    cover(away);paint();
    document.getElementById('stage').focus({preventScroll:true});
  });
  paint();
  return {
    get active(){return on&&!away;},
    cover,action(name,pitch=0){if(on&&!away)bed.action(name,context.currentTime,pitch);},
    update(active){if(on&&!away)bed.follow(context.currentTime,active);},
    state:()=>({on,away,loaded,state:context?.state??'idle'})
  };
}
