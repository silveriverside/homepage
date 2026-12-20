// 仅在明确点「听」后创建。风、浅水和低音在本地合成，不拉取音频。
export function sound(button) {
  let context, master, wind, hum, on=false, prev=-1, last=-1;
  function note(frequency,duration,level) {
    if(!on || !context) return;
    const tone=context.createOscillator(),env=context.createGain(),now=context.currentTime;
    tone.frequency.value=frequency;
    env.gain.value=.0001;
    env.gain.exponentialRampToValueAtTime(level,now+.032);
    env.gain.exponentialRampToValueAtTime(.0001,now+duration);
    tone.connect(env).connect(master);
    tone.start(); tone.stop(now+duration);
  }
  function init() {
    context=new AudioContext();
    master=context.createGain();
    master.gain.value=0;
    master.connect(context.destination);
    const noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*.52-.26;
    const source=context.createBufferSource();
    source.buffer=noise;
    source.loop=true;
    wind=context.createBiquadFilter();
    wind.type='lowpass';
    wind.frequency.value=640;
    source.connect(wind).connect(master); source.start();
    hum=context.createGain();
    hum.gain.value=.05;
    hum.connect(master);
    for(const f of [55,82.41,110.27,165.05]) {
      const partial=context.createOscillator();
      partial.frequency.value=f;
      partial.connect(hum);partial.start();
    }
  }
  button.onclick=()=>{
    if(!context) init();
    on=!on;
    if(on) context.resume();
    button.setAttribute('aria-pressed',on);
    button.textContent=on ? '静' : '听';
    master.gain.setTargetAtTime(on ? .43 : 0,context.currentTime,.074);
    if(on) note(329.63,2,.12);
  };
  document.addEventListener('visibilitychange',()=>{
    if(!context || !on) return;
    if(document.hidden) context.suspend(); else context.resume();
  });
  function step(time,death,world) {
    if(!on || !context) return;
    const end=death && time>5.6 && time<10.27 && world!=='sg';
    wind.frequency.setTargetAtTime(end ? 65 : 530+120*Math.sin(time*.7),context.currentTime,.17);
    hum.gain.setTargetAtTime(end ? .006 : .041,context.currentTime,.26);
    const cues=death ? [[.75,440],[2.43,329.63],[4.1,246.94],[10.66,329.63],[12.16,493.88],
      [15.15,659.25],[18.42,220],[19.06,329.63],[20.59,440]] :
      [[2.27,329.63],[6.78,659.25],[10.58,220],[12.14,329.63],[14.65,493.88],[15.62,659.25]];
    for(const [at,f] of cues) if(time>=at && prev<at && time-at<.36) note(f,2.63,.117);
    prev=time;
  }
  function drop() {
    if(!context || context.currentTime-last<.12) return;
    note(484+Math.random()*96,.51,.054);
    last=context.currentTime;
  }
  let roomTime=-1;
  function room(view,t) {
    if(!on || !context) return;
    const cues=[[1.44,82.41],[4.72,110],[5.5,220],[7.37,329.63],[8.95,493.88],
      [12.15,246.94],[14.78,369.99],[17.23,329.63],[18.01,440],[19.41,659.25],
      [20.37,493.88],[21.3,440],[22.56,329.63],[24.9,879.4],[25.19,1174.66],[25.42,987.77]];
    for(const [at,f] of cues) if(t>=at && roomTime<at && t-at<.41) {
      note(f,view==='coin' ? .62 : 2.23,view==='coin' ? .053 : .109);
    }
    roomTime=t;
  }
  return {step,drop,room};
}
