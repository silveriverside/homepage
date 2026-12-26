// 微距镜头背后的远山、雾与日光：一块着色器平面。
// 来源：澄 preview/cheng/flower.js（codex/cheng-tide @ c6e2a25），着色器原样保留。
// amount：整幅画面的显隐（镜头离开微距时由下一段接管）；again：回到花园时，山腰上那一扇窗亮着。
import * as T from 'three';

export function createBackdrop(scene) {
  const mesh = new T.Mesh(new T.PlaneGeometry(52, 26), new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { amount: { value: 1 }, time: { value: 0 }, again: { value: 0 } },
    vertexShader: `varying vec2 tex;
      void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 tex;
      uniform float amount,time,again;
      float hash(vec2 p){return fract(sin(dot(p,vec2(111.11,54.13)))*4219.14);}
      float field(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=(tex-.5)*vec2(6.,3.);
        vec2 cloud=p*vec2(3.,9.)+vec2(.028*time,0.);
        float brush=field(cloud*vec2(3.,6.)+field(cloud*3.));
        vec3 c=mix(vec3(.18,.31,.395),vec3(.013,.043,.093),smoothstep(.0,.48,p.y));
        c*=.63+.34*field(cloud+brush*.17)+brush*.23;
        c+=vec3(.37,.26,.127)*exp(-length(p-vec2(.31,.13))*6.);
        for(int j=0;j<4;j++){
          float k=float(j);
          float h=.093*field(vec2(6.*p.x+k,k))+.057*sin(9.*p.x+2.*k)-.057*k;
          h+=.02*field(vec2(63.*p.x,k))+.013*brush;
          vec3 blue=mix(vec3(.072,.146,.18),vec3(.006,.025,.045),k*.32);
          c=mix(c,blue*(.66+.47*brush),1.-smoothstep(h-.011,h+.006,p.y));
        }
        c+=vec3(.031,.046,.068)*exp(-abs(p.y+.12)*18.)*field(cloud*1.62);
        // 回到花园时，山腰上很小的一扇窗还亮着。
        vec2 q=p-vec2(-.391,-.091);
        float pane=(1.-smoothstep(.002,.0055,abs(q.x)))*(1.-smoothstep(.003,.006,abs(q.y)));
        c+=again*vec3(1.,.54,.112)*(pane+.34*exp(-78.*length(q)));
        for(int i=0;i<22;i++){
          float f=float(i), h=hash(vec2(f,16.));
          float y=p.y+.54;
          float blade=p.x-.082*f+.9+y*(.87*h-.52)+y*y*.24*sin(f+time+again);
          float m=(1.-smoothstep(.004,.014,abs(blade)))*(1.-smoothstep(.21,.29+.26*h,y));
          c=mix(c,vec3(.006,.033,.029)*(.44+h),m*.94);
        }
        c*=.93+.118*hash(gl_FragCoord.xy);
        gl_FragColor=vec4(c,amount);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.set(-1, 1.6, 20);
  mesh.renderOrder = -3;
  scene.add(mesh);
  return {
    mesh,
    update(time, amount = 1, again = 0) {
      mesh.material.uniforms.time.value = time;
      mesh.material.uniforms.amount.value = amount;
      mesh.material.uniforms.again.value = again;
    },
    dispose() {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
