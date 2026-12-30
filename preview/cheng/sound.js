// 本地合成。所有发声都由点「听」或离线审片触发，不请求麦克风。
const roomNotes=[[1.44,82.41],[4.72,110],[5.5,220],[7.37,329.63],[8.95,493.88],
  [12.15,246.94],[14.78,369.99],[17.23,329.63],[18.01,440],[19.41,659.25],
  [20.37,493.88],[21.3,440],[22.56,329.63],[24.9,879.4],[25.19,1174.66],[25.42,987.77]];

export function score(context) {
  const master=context.createGain(), breeze=context.createGain(), bed=context.createGain();
  master.gain.value=0;
  master.connect(context.destination);
  bed.gain.value=.038;
  bed.connect(master);
  for(const f of [55,82.41,110.27,165.05]) {
    const bass=context.createOscillator();
    bass.frequency.value=f;
    bass.connect(bed);
    bass.start();
  }
  const noise=context.createBuffer(1,context.sampleRate*7,context.sampleRate);
  const data=noise.getChannelData(0);
  let seed=624;
  for(let i=0;i<data.length;i++) {
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    data[i]=(seed/4294967296-.5)*.74;
  }
  const source=context.createBufferSource();
  source.buffer=noise;
  source.loop=true;
  const wind=context.createBiquadFilter();
  wind.type='lowpass';
  wind.frequency.value=630;
  source.connect(wind).connect(breeze).connect(master);
  source.start();

  function tone(t,f,seconds,level,attack=.021,end=f) {
    const osc=context.createOscillator(),env=context.createGain();
    osc.frequency.value=f;
    if(end!==f) {
      osc.frequency.setValueAtTime(f,t);
      osc.frequency.exponentialRampToValueAtTime(end,t+seconds);
    }
    env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(level,t+attack);
    env.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    osc.connect(env).connect(master);
    osc.start(t); osc.stop(t+seconds);
  }
  function chime(t,f,duration,power) {
    tone(t,f,duration,power);
    tone(t+.014,f*2.002,duration*.67,power*.22);
    tone(t+.007,f*3.004,duration*.47,power*.058);
  }
  function air(t,f,width,seconds,level) {
    const filter=context.createBiquadFilter(),env=context.createGain();
    filter.type='bandpass';
    filter.frequency.value=f;
    filter.Q.value=width;
    const grain=context.createBufferSource();
    grain.buffer=noise;
    grain.connect(filter).connect(env).connect(master);
    env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(level,t+seconds*.23);
    env.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    grain.start(t);grain.stop(t+seconds);
  }
  let previous=-1,chapter='',volume='';
  function update(t,place,time,world='alpha',crest=Infinity,push=Infinity,side=0,landed=Infinity) {
    if(place!==chapter) {previous=-1;chapter=place;}
    const death=place==='death', inside=place==='rooms';
    const end=death && time>5.6 && time<10.27 && world!=='sg';
    const quiet=death && time>=8.61 && time<11.24;
    const zone=quiet ? 'quiet' : end ? 'dark' : inside ? 'rooms' : 'lake';
    const here=at=>time>=at && previous<at && time-at<.39;
    if(zone!==volume) {
      volume=zone;
      const taper=quiet ? .053 : .29;
      wind.frequency.setTargetAtTime(quiet ? 60 : end ? 180 : inside ? 333 : 655,t,taper);
      breeze.gain.setTargetAtTime(quiet ? .001 : end ? .28 : inside ? .4 : .31,t,taper);
      bed.gain.setTargetAtTime(quiet ? 0 : end ? .015 : inside ? .027 : .008,t,taper);
    }
    if(inside) for(const [at,f] of roomNotes) if(here(at)) {
      const coin=inside && at>=24;
      chime(t,f,coin ? .72 : 3.31,coin ? .085 : .128);
      if(coin) air(t,2280,2.4,.18,.71);
    }
    if(inside) {
      for(const d of [.21,.41,.54,.63,.69,.73]) if(here(landed+d))
        tone(t,1128+d*614,.14,.084*(1-d),.004,842);
      if(here(32)){
        if(side<0) air(t,936,.54,4.52,.31);
        else if(side>0) tone(t,164,2.1,.108,.29,55);
        else chime(t,493.88,4.56,.079);
      }
      if(here(33.97) && side>0) air(t,230,.74,1.44,.36);
      if(here(1.35)) tone(t,160,.84,.064,.17,74);
      if(here(7.45)) air(t,1920,.81,.95,.193);
      if(here(12.11)) air(t,330,1.53,1.36,.47);
    } else if(death) {
      for(const step of [.19,.83,1.48,2.14,2.8,3.51,4.22,4.97,5.76,6.53,7.36]){
        if(!here(step)) continue;
        air(t,179,.8,.26,.3);
        air(t+.049,930,.57,.23,.11);
      }
      if(here(6.69)) tone(t,109,.9,.081,.057,71);
      if(world!=='sg' && here(8.12)) {
        tone(t,136,.51,.22,.075,39);
        air(t,1050,1.3,.45,.6);
      }
      if(here(11.53)) air(t,812,.61,3.54,.163);
      if(here(19.53)) air(t,2815,.71,.46,.12);
    } else {
      if(here(2.4)) air(t,770,.5,2.5,.27);
      if(here(6.82)) tone(t,366,.24,.15,.008,922);
      if(here(crest)) air(t,442,1.7,2.7,.33);
      if(here(crest+2.81)) {
        air(t,193,.69,3.3,.63);
        air(t+.57,1135,.71,2.1,.38);
      }
      for(const d of [4.72,5.12,6.1,7.85,9.57,10.22,10.94,11.14])
        if(here(crest+d)) tone(t,423+18*d,.19,.081,.008,912);
      if(here(push)) {
        air(t,315,1.1,.68,.49);
        tone(t,195,1.35,.096,.19,84);
        air(t+.18,614,2.1,1.39,.38);
        tone(t+.17,865,.28,.087,.005,651);
      }
    }
    previous=time;
  }
  function enable(on,t=context.currentTime) {
    master.gain.setTargetAtTime(on ? .55 : 0,t,.061);

  }
  return {update,enable,drop:t=>tone(t,431,.49,.072,.009,684)};
}

export function sound(button) {
  let context, music, on=false,last=-1,covered=false;
  button.onclick=()=>{
    if(!context) {
      context=new AudioContext();
      music=score(context);
    }
    on=!on;
    if(on) context.resume();
    button.setAttribute('aria-pressed',on);
    button.textContent=on ? '静' : '听';
    music.enable(on);
  };
  function sync() {
    if(!context || !on) return;
    if(document.hidden || covered) context.suspend();
    else context.resume();
  }
  document.addEventListener('visibilitychange',sync);
  function drop() {
    if(!on || context.currentTime-last<.12) return;
    last=context.currentTime;
    music.drop(last);
  }
  return {
    step:(time,death,world,crest,push)=>{if(on) music.update(context.currentTime,death ? 'death' : 'rise',time,world,crest,push);},
    room:(time,side,landed)=>{if(on) music.update(context.currentTime,'rooms',time,'alpha',Infinity,Infinity,side,landed);},
    cover(value) { covered=value; sync(); },
    drop
  };
}
