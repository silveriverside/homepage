// 掠过树梢时，树叶也要有背面和厚度。宽笔团出树冠，分叉的短笔留给外沿和藤梢。
// 自绘 16 个笔头。每一笔在枝条的局部坐标里，倒影和主镜头看的是同一面树冠。
import * as T from 'three';
import { V, TAU, random } from '../../lib/geometry.js';

function brushAtlas() {
  const page=document.createElement('canvas');
  page.width=page.height=512;
  const g=page.getContext('2d'), rng=random(5199);
  // 笔肚浓，边缘分成刷毛。切掉几道负形，树冠里才会有透光的缝。
  function flick(x,y,angle,l,w,bend) {
    g.save();g.translate(x,y);g.rotate(angle);
    const fill=g.createLinearGradient(0,0,l,0);
    fill.addColorStop(0,'#8f827b');fill.addColorStop(.43,'#d6c7aa');fill.addColorStop(.83,'#fffbde');fill.addColorStop(1,'#ece3cd');
    g.fillStyle=fill;g.beginPath();g.moveTo(0,0);
    g.bezierCurveTo(l*.26,-w+bend*.5,l*.68,-w*.98+bend,l,0);
    g.bezierCurveTo(l*.74,w*.39+bend,l*.52,w*1.08+bend*.5,0,0);
    g.fill();
    for(let j=0;j<12;j++){
      const p=rng()-.53, b=(p*w*1.62+bend);
      const a=rng()*.19, end=(.53+rng()*.54);
      g.strokeStyle=j%4===0?'rgba(105,76,59,.43)':'rgba(255,247,213,.61)';
      g.lineWidth=.61+rng()*1.81;
      g.beginPath();g.moveTo(a*l,p*w*.56);g.quadraticCurveTo(.51*l,b,end*l,p*w*.53);g.stroke();
    }
    g.restore();
  }
  for(let index=0;index<16;index++) {
    g.save();
    g.translate((index%4)*128,Math.floor(index/4)*128);
    g.beginPath();g.rect(4,4,120,120);g.clip();
    if(index<4) {
      // 暗面里咬出小叶的轮廓，往外几笔有些飞白。
      flick(14,75,-.25,94,47,5);
      for(let i=0;i<24;i++) {
        const a=i*2.39996+index*.6;
        const d=Math.sqrt(rng());
        flick(33+Math.cos(a)*22*d,68+Math.sin(a)*39*d,-.08+.43*Math.sin(a)+.3*(rng()-.5),38+rng()*32,7+12*rng(),rng()*11-5);
      }
    } else if(index<8) {
      for(let i=0;i<5;i++) flick(14+rng()*27,62+rng()*17,.34*i-.76,53+31*rng(),10+11*rng(),3+7*rng());
    } else if(index<12) {
      flick(11,58+rng()*9,.26*rng()-.12,101,25+rng()*17,26*rng()-12);
    } else {
      flick(14,66,-.13,97,41,rng()*12);
      flick(19,62,-.82,60,27,-5);flick(20,68,.66,57,29,3);
      g.strokeStyle='#efdb95';g.lineWidth=1.9;
      g.beginPath();g.moveTo(7,65);g.quadraticCurveTo(56,65,84,54);g.stroke();
    }
    g.restore();
  }
  const map=new T.CanvasTexture(page);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=2;
  return map;
}

export function createFoliage(lite) {
  const rng = random(10253);
  const matrices=[], colors=[], stamps=[];
  const shape=new T.PlaneGeometry(1,1,2,1), point=shape.attributes.position;
  for(let k=0;k<point.count;k++) point.setZ(k,Math.abs(point.getX(k))*.27+point.getY(k)*point.getX(k)*.35);
  const scale=V(), center=V(), q=new T.Quaternion(), orient=new T.Euler(), matrix=new T.Matrix4();
  const tint=new T.Color(), sky=new T.Color(0x282639);
  function stroke(p,w,h,angle,yaw,pitch,layer,color,light) {
    scale.set(w,h,Math.min(w,h));
    q.setFromEuler(orient.set(pitch,yaw,angle,'YXZ'));
    center.copy(p);
    matrix.compose(center,q,scale);
    matrices.push(...matrix.elements);
    tint.set(color).multiplyScalar(light).lerp(sky,.26*(1-light*.42));
    colors.push(tint.r,tint.g,tint.b);
    stamps.push(layer*4+Math.floor(rng()*4),rng()*TAU,layer===3 ? .45 : layer===0 ? .21 : .63);
  }
  return {
    // 主体以交叠的宽笔形成，切面略斜，俯看与仰看都不会露底。
    mass(p,r,color,light,lean) {
      const bend=(rng()-.5)*.94+.13*lean;
      stroke(p,r*2.93,r*2.05,bend,(rng()-.5)*1.3,-.26-rng()*.69,0,color,.11+.51*light);
      stroke(p,r*2.49,r*1.67,.32-bend,rng()*2.27,-.41-rng()*.9,0,color,.112+.64*light);
      if (!lite) stroke(p,r*2.94,r*1.65,-.43,rng()*2.41,-1.2,1,color,.15+.53*light);
    },
    leaf(p,r,tilt,color,light) {
      const kind=rng()>.63 ? 1 : 2;
      stroke(p,r*1.69,r*(kind===1?1.37:1.02),tilt,rng()*2.79-1.34,-.89+rng()*1.24,kind,color,.16+light*(.56+rng()*.72));
    },
    ivy(p,r,side,color) {
      const tilt=side*.96-1.54;
      stroke(p,r*2.19,r*1.62,tilt+.62*rng(),rng()-.55,.19+rng()*.53,3,color,.41+rng()*.48);
      if(!lite) stroke(p,r*1.9,r*1.35,-1.87*side-1.5,rng()*1.94-.9,-.47,2,color,.46+rng()*.64);
    },
    finish(parent) {
      const map=brushAtlas();
      const material=new T.MeshBasicMaterial({map,alphaTest:.31,side:T.DoubleSide});
      const breeze={value:0};
      const bend=shader=>{
        shader.uniforms.breeze=breeze;
        shader.vertexShader='attribute vec3 stamp; uniform float breeze;\n'+shader.vertexShader
          .replace('#include <uv_vertex>',`
            #include <uv_vertex>
            // Canvas 的左上格对应纹理左上角。边距挡住相邻格的颜色。
            vMapUv = (vec2(mod(stamp.x,4.),3.-floor(stamp.x/4.)) + .026 + .948 * uv)*.25;
          `)
          .replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 anchor = instanceMatrix[3].xyz;
            float gust = sin(breeze * 1.24 + anchor.x * 1.3 + anchor.z * 1.1);
            float flutter = .047 * sin(breeze * 3.13 + stamp.y) + .072 * gust;
            transformed.y += stamp.z * flutter * (uv.x + .12);
            transformed.z += stamp.z * .093 * gust;
          `);
      };
      material.onBeforeCompile=shader=>{
        bend(shader);
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>', `
            #include <project_vertex>
            #ifdef USE_INSTANCING_COLOR
              // 逆光树叶的亮尖只在近看时收进冷影。保留叶子的色相和远处的金边。
              float nearLeaf = 1. - smoothstep(5.,12.,-mvPosition.z);
              float glint = smoothstep(.16,.87,vColor.r);
              vColor.rgb *= mix(vec3(1.),vec3(.51,.53,.68),nearLeaf*glint);
            #endif
          `);
      };
      material.addEventListener('dispose',()=>map.dispose());
      shape.setAttribute('stamp',new T.InstancedBufferAttribute(new Float32Array(stamps),3));
      const tree=new T.InstancedMesh(shape,material,stamps.length/3);
      tree.instanceMatrix.array.set(matrices);
      tree.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3);
      // 只在第一帧烘一次日影。深度也要读同一格的透明轮廓，不能把一整张方片印到墙上。
      tree.castShadow=true;
      tree.customDepthMaterial=new T.MeshDepthMaterial({map,side:T.DoubleSide,alphaTest:.36,depthPacking:T.RGBADepthPacking});
      tree.customDepthMaterial.onBeforeCompile=bend;
      tree.computeBoundingSphere();
      tree.boundingSphere.radius+=.19;
      parent.add(tree);
      return (time,inside)=>{breeze.value=time;tree.visible=!inside;};
    }
  };
}
