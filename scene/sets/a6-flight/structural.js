// 进入梦境后，瓦、鱼与蝶使用同一个着色程序和实例布局。切换形态只换局部标架。
// 这样第一次触碰蝶翼时，驱动不需要再为十二个波长准备另一份程序。
import { structuralColour, vertexFrame } from './pigment.js';
import { attributes, shellForm, facet } from './lamella.js';
import { meridian, alignScale, lateral } from './meridian.js';
import { lattice, tessera } from './compound.js';
import { flap, band } from './forewing.js';

const field=`
uniform float u_flowT;
float surfZ(vec2 p){
  return 0.70*sin(0.52*p.x + 0.33*p.y + 0.6 + 0.35*u_flowT)
       + 0.40*sin(0.28*p.x - 0.71*p.y + 1.9 - 0.28*u_flowT)
       + 0.18*sin(1.05*p.x + 0.86*p.y + 0.3 + 0.50*u_flowT)
       + 0.07*sin(1.83*p.x - 1.52*p.y + 2.4 - 0.60*u_flowT);
}
vec2 surfGrad(vec2 p){
  vec2 g = 0.70*cos(0.52*p.x + 0.33*p.y + 0.6 + 0.35*u_flowT)*vec2(0.52, 0.33);
  g += 0.40*cos(0.28*p.x - 0.71*p.y + 1.9 - 0.28*u_flowT)*vec2(0.28, -0.71);
  g += 0.18*cos(1.05*p.x + 0.86*p.y + 0.3 + 0.50*u_flowT)*vec2(1.05, 0.86);
  g += 0.07*cos(1.83*p.x - 1.52*p.y + 2.4 - 0.60*u_flowT)*vec2(1.83, -1.52);
  return g;
}`;

export const vertexShader=`${attributes}
${flap}
uniform float faceSide,wing;
in vec4 path;
out vec3 indexV;
uniform float tile,wrap,u_crystal;
${tessera}
${meridian}
invariant gl_Position;
${field}
${vertexFrame}
${shellForm}
void main(){
  indexV=path.xyz;
  if(wing>0.){
    vec2 ab=i_ab;
    float h=path.z;
    vec2 stepDir=vec2(cos(path.w+i_ang.y),sin(path.w+i_ang.y));
    vec3 core=flit(ab,h);
    vec3 flow=normalize(flit(ab+.0016*stepDir,h)-core);
    vec3 ax=normalize(flit(ab+.0016*vec2(stepDir.y,-stepDir.x),h)-core);
    vec3 n=normalize(cross(ax,flow))*faceSide;
    float tau=i_ang.x;
    vec3 ay2=flow*cos(tau)+n*sin(tau);
    vec3 az2=n*cos(tau)-flow*sin(tau);
    vec3 center=(modelMatrix*vec4(core+n*(.003+i_geo.w),1.)).xyz;
    ax=mat3(modelMatrix)*ax;
    ay2=mat3(modelMatrix)*ay2;
    az2=mat3(modelMatrix)*az2;
    ${facet}
    glassId=glassUV=vec2(0.);
    gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
    return;
  }
  // 1) 曲面局部标架：法线 + 流动方向
  float spin = -1.570796327*tile;
  vec2 ab = mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*i_ab;
  vec2 g = mix(surfGrad(ab),vec2(0.,-.086+.083*ab.y),tile);
  vec3 n = normalize(vec3(-g.x, -g.y, 1.0));
  float th = 0.32 + 0.26*sin(0.38*ab.x + 0.22*ab.y + 0.25*u_flowT) + 0.35*g.x + i_ang.y;
  th=mix(th,.022*ab.x+i_ang.y,tile)+spin;
  vec2 d2 = vec2(cos(th), sin(th));
  vec3 flow = normalize(vec3(d2, dot(g, d2)));
  vec3 ay = normalize(flow - n*dot(flow, n));
  vec3 ax = cross(ay, n);
  float tau = i_ang.x;
  vec3 ay2 = ay*cos(tau) + n*sin(tau);
  vec3 az2 = -ay*sin(tau) + n*cos(tau);
  vec3 center = vec3(ab, mix(surfZ(ab),-.086*ab.y+.0415*ab.y*ab.y,tile)) + n*i_geo.w;

  if(wrap>0.){
    ${alignScale}
    float s=wrap;
    ax=mix(ax,side*span*mask,s);
    ay2=mix(ay2,forward*(.65+.33*span)*mask,s);
    az2=mix(az2,lifted*.68*span,s);
    center=mix(center,anchor,s);
  }
  ${facet}
  glassId=vec2(0.);glassUV=vec2(0.);
  if(u_crystal>0.)meet(wp,a_uv,a_side,ab,u_crystal,i_ang.z);
  gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
}`;

export const fragmentShader=`${structuralColour}
uniform float wrap,u_crystal,wing;
in vec3 indexV;
const float TAU2=6.283185307;
${band}
in vec2 glassUV,glassId;
${lattice}
${lateral}
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;
void main(){
  vec3 col=pearl();
  if(wing>0.){
    col=pattern(v_ab,indexV,v_seed.x,col,v_ao,normalize(v_normal));
    col*=.92+.08*smoothstep(.06,.86,v_ao);
    outColor=vec4(col,1.);
    outAux=vec4(clamp((length(v_worldPos-u_camPos)-u_focus.x)/u_focus.y,-1.,1.),0.,0.,1.);
    return;
  }
  float fog = smoothstep(u_fog.z, u_fog.w, distance(v_ab, u_fog.xy));
  if(wrap>0.){
    col=mix(clamp(col,0.,6.),scaleTone(col),wrap);
    fog*=1.-wrap;
    fog=min(1.,fog+wrap*smoothstep(3.41,3.61,abs(v_ab.y)));
  }
  if(u_crystal>0.){
    vec3 houses=memory(glassUV,glassId,.48+.36*cos(glassId.x*1.93+glassId.y*1.34));
    float leave=clamp((1.-u_crystal)*1.432-.298*v_seed.y-.102*length(glassId)/6.,0.,1.);
    col=mix(houses,col,smoothstep(.017,.927,leave));
    float sink=smoothstep(.047,.293,1.-u_crystal);
    col*=mix(1.,.938+.046*dot(normalize(v_normal),normalize(vec3(.116,.217,.921))),sink);
    fog*=1.-u_crystal;
  }
  outColor = vec4(col*(1.0 - fog), 1.0 - fog);
  outAux = vec4(clamp((distance(v_worldPos, u_camPos) - u_focus.x)/u_focus.y, -1.0, 1.0), 0.0, 0.0, 1.0);
}`;
