// 镜像不使用摄像头。两扇窗各自嵌入半面旧镜。
// R、G、B 分别记下身体、头部和发丝上的边光，让三者对视线有不同的滞后。
import * as T from 'three';
import { random, TAU } from '../../lib/geometry.js';

function drawing(){
  const c=document.createElement('canvas');
  c.width=864;c.height=1152;
  const p=c.getContext('2d');
  const rng=random(52647);
  p.fillStyle='#000';p.fillRect(0,0,864,1152);
  p.globalCompositeOperation='lighter';
  // 肩线的位置稍稍不对称，衣领在左侧叠了一片。
  p.fillStyle='#f40000';
  p.fill(new Path2D('M367 535 Q386 634 363 676 L326 689 L311 723 C281 755 92 786 58 854 Q32 890 3 1152 L864 1152 Q830 910 804 868 C773 822 704 800 609 762 Q568 744 536 710 L527 687 L504 674 Q481 651 494 527 Z'));
  p.lineCap='round';
  function stroke(d,width=1,blue=126) {
    p.strokeStyle='rgb(0,0,'+blue+')';p.lineWidth=width;p.stroke(new Path2D(d));
  }
  stroke('M325 695 Q371 737 403 755 L389 762 Q354 760 311 727',3,68);
  stroke('M369 670 Q377 704 433 731 M413 777 Q428 804 442 890',1.5,38);
  stroke('M503 683 C487 722 437 754 436 772 M518 683 Q465 768 444 776',2,28);
  stroke('M258 760 Q88 806 61 858 L49 883 M103 827 L71 908 M105 837 Q139 908 117 977',3.7,73);
  stroke('M240 782 L183 814 L290 783 M80 874 L55 952',2,39);
  // 约四分之三侧脸，额、眉、鼻尖、下唇与下颌各自转折，不给出五官。
  p.fillStyle='#00ee00';
  p.fill(new Path2D('M553 528 C584 468 576 380 533 330 Q502 288 443 288 C374 268 294 337 307 405 L301 437 Q294 455 298 464 L301 476 Q301 482 280 513 Q278 521 302 524 Q306 534 302 539 Q302 544 310 547 L308 554 Q307 557 316 562 Q321 567 322 581 C324 601 335 610 359 612 L408 611 Q456 604 496 567 Z'));
  p.fill(new Path2D('M308 453 Q277 407 285 360 L296 371 Q296 314 352 283 L340 281 Q390 250 465 265 L450 255 C562 262 613 325 593 425 L605 404 Q605 456 579 484 Q586 493 568 533 Q578 517 584 516 Q564 557 512 579 L512 592 Q498 581 473 553 Q501 535 496 493 C495 446 465 443 450 469 L424 496 L411 463 L393 434 L388 451 L368 416 L367 427 L343 407 L309 404 Z'));
  for(let i=0;i<106;i++){
    const x=334+196*rng(),y=263+Math.abs(x-420)*.46+rng()*32;
    const r=(rng()-.5)*78;
    p.strokeStyle=i%3?'#00d500':'#000051';p.lineWidth=.33+2.18*rng();
    const hx=292+43*rng();
    p.beginPath();p.moveTo(x,y);
    p.bezierCurveTo(x-88,y-56+r,hx-26+r,322+r*2,hx+r,381+r);
    p.stroke();
  }
  for(let i=0;i<40;i++){
    const x=529+rng()*46,y=403+rng()*55;
    p.lineWidth=rng()*2.71+.46;p.strokeStyle='#00dc00';
    p.beginPath();p.moveTo(x,y);
    p.quadraticCurveTo(x+67*rng(),528,x-33+rng()*49,542+38*rng());
    p.stroke();
  }
  stroke('M292 406 Q279 357 304 332 M306 375 Q309 338 345 318',6,146);
  stroke('M340 296 Q365 269 406 269',4,220);
  stroke('M310 411 C301 438 292 459 302 475 L280 513 L288 519 M303 537 L308 544 M322 565 Q320 603 346 607',3,194);
  stroke('M302 517 L317 519 M449 473 Q478 444 480 490 L467 514',2,61);
  stroke('M339 477 Q326 467 322 473 M445 520 L429 549 L392 590',1.3,27);
  const map=new T.CanvasTexture(c);
  map.minFilter=T.LinearMipmapLinearFilter;
  return map;
}

function foxing(){
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=1024;
  const g=canvas.getContext('2d'),rng=random(811);
  g.fillStyle='#000';g.fillRect(0,0,768,1024);
  for(let i=0;i<125;i++) {
    const x=rng()*768,y=rng()*1024;
    const a=(rng()-.5)*.31;
    g.lineWidth=.36+rng();g.strokeStyle=i%5?'#c4000024':'#f1000062';
    g.beginPath();g.moveTo(x,y);g.lineTo(x+112*a,y-56*rng());g.stroke();
  }
  g.translate(384,512);
  for(let i=0;i<4370;i++){
    const a=TAU*rng(),r=1-Math.pow(rng(),3.6);
    const x=385*Math.cos(a)*r,y=512*Math.sin(a)*r;
    const w=(.19+rng()**4*4.37)*(.27+.73*r**8);
    g.fillStyle='#00ff0054';g.beginPath();g.arc(x-.2,y+.61,w,0,TAU);g.fill();
    g.fillStyle=i%3?'#8800009f':'#ed0000c9';
    g.beginPath();g.arc(x,y,w*.93,0,TAU);g.fill();
  }
  return new T.CanvasTexture(canvas);
}

export function silvered(leaves,w) {
  const body=drawing(),spots=foxing();
  const still={
    portrait:{value:body},fog:{value:spots},time:{value:0},mood:{value:0},bend:{value:0},
    head:{value:new T.Vector2()},hand:{value:new T.Vector2()},touch:{value:0}
  };
  const material=new T.ShaderMaterial({
    uniforms:still,vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D portrait,fog;
      uniform float time,mood,bend,touch;
      uniform vec2 head,hand;
      varying vec2 p;
      float id(vec2 a){
        vec3 q=fract(a.xyx*vec3(.106,.129,.194));q+=dot(q,q.yzx+47.2);
        return fract(q.x*(q.y+q.z));
      }
      float noise(vec2 a){
        vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);
        return mix(mix(id(i),id(i+vec2(1,0)),f.x),mix(id(i+vec2(0,1)),id(i+1.),f.x),f.y);
      }
      void main(){
        vec2 uv=p*.5+.5;
        float d=length(p);
        float mark=id(floor(uv*920.));
        float salt=noise(uv*28.)*.39+noise(uv*53.)*.32+noise(uv*114.)*.25;
        float coat=smoothstep(.84,1.1,d+salt*.054);
        vec2 q=p+vec2(-.064*head.x,-.062*head.y);
        float strip=q.x-q.y*.41+.64-1.16*mood+.074*sin(time*1.23)+bend*.22;
        float crack=1.-smoothstep(.001,.006,abs(p.x));
        float distanceToFinger=length((p-hand)*vec2(.76,1.));
        float rub=touch*(1.-smoothstep(.013,.19,distanceToFinger+.047*salt));
        float ripple=touch*sin(56.*distanceToFinger-4.91*time)*exp(-distanceToFinger*4.);
        vec2 drift=vec2(.019*sin(time*1.62)+head.x*.075,.011*sin(1.76*time)+head.y*.032);
        vec2 point=(uv-.5)*mix(1.31,.91,mood)+.5-.011*salt+.008*ripple;
        vec2 local=clamp(point-drift,0.,1.);
        vec2 shirt=clamp(point-drift*.58,0.,1.);
        float depth=mix(4.61,1.08,mood)-.83*rub;
        vec3 top=texture2D(portrait,local,depth).rgb;
        vec3 lower=texture2D(portrait,shirt,depth).rgb;
        float person=smoothstep(.15,.96,max(lower.r,top.g));
        float glint=mix(lower.b,top.b,smoothstep(.46,.54,point.y));
        // 关窗前仅有黄昏的反光。合到一起，暗处的肩膀才盖住远端一盏灯。
        vec2 sun=q-vec2(-.34,.179);
        float light=length(sun*vec2(.76,1.));
        vec3 corona=vec3(1.,.607,.228)*(exp(-light*8.)+.6*exp(-light*24.));
        vec3 sky=mix(vec3(.009,.016,.046),vec3(.096,.251,.362),smoothstep(-.41,.42,q.y));
        sky+=.021*salt+.043*noise(uv*vec2(5.,31.))+corona;
        float shape=texture2D(portrait,local-vec2(.012,.005),3.11).g;
        vec3 edge=vec3(.71,.462,.194)*(.13*shape*(1.-person)+.92*glint);
        vec3 backlight=mix(sky,vec3(.005,.011,.031)+.012*salt,person)+edge;
        float vertical=smoothstep(.82,.92,sin(.61+q.x*11.5+q.y*.29+bend*4.));
        vec3 black=vec3(.007,.013,.034)+vec3(.031,.016,.009)*vertical;
        black+=vec3(.25,.13,.054)*exp(-16.*length(q-vec2(-.42+bend,.03)));
        vec3 colour=mix(black,backlight,mood);
        float hairlight=exp(-58.*strip*strip)+.29*exp(-230.*pow(abs(strip-.24),2.));
        colour+=vec3(.042,.081,.11)*hairlight*(.35+.65*mood);
        vec3 scars=texture2D(fog,uv).rgb;
        float metal=smoothstep(.8,.94,salt*.66+coat*.61+.131*mark);
        vec3 oxide=mix(vec3(.18,.091,.047),vec3(.029,.112,.118),salt);
        colour=mix(colour,oxide,metal*.83+scars.r*.16);
        colour=colour*(1.-.51*crack)+.023*scars.g+.008*mark;
        colour+=.012*coat+.024*pow(d,31.)+.1*rub+.047*ripple;
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`
  });
  const plates=[];
  for(const {s,sash} of leaves){
    const plate=new T.Mesh(new T.CircleGeometry(1,78,s<0?TAU/4:-TAU/4,TAU/2),material);
    plate.scale.set(.767,1.042,1);
    plate.position.set(-s*w,0,.062);
    sash.add(plate);plates.push(plate);
  }
  const uv=new T.Vector2();
  let held=false;
  return {
    hold(ray){
      const target=ray.intersectObjects(plates,false)[0];
      if(!target)held=false;
      if(target){
        uv.copy(target.uv).multiplyScalar(2).subScalar(1);
        held=true;
      }
      return !!target;
    },
    release(){held=false;},
    update(time,closed,opening,sight,dt){
      still.mood.value=closed;
      still.bend.value=opening;
      still.time.value=time;
      still.head.value.lerp(sight,1-Math.exp(-dt*4.17));
      still.hand.value.lerp(uv,1-Math.exp(-dt*16));
      still.touch.value=T.MathUtils.damp(still.touch.value,held?1:0,held?12:3,dt);
    },
    state(){return {mirror:still.mood.value,hand:still.touch.value,face:still.head.value.toArray()};}
  };
}
