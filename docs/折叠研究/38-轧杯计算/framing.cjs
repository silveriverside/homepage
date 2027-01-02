'use strict';
// 不依赖浏览器的投影检查。所有杯子用实际网格、视角与相机计算边缘。
// 轧辊和局部观察不纳入整片检查，离画是其叙事的一部分。
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'../../../assets/48-rolled-cup');
const g=vm.createContext({});
for(let p of ['motion','shape','read','mesh','light','renderer','viewer']){
  vm.runInContext(fs.readFileSync(path.join(root,p+'.js'),'utf8'),g);
}
const {V,R,G,C,M}=vm.runInContext('({V:CupView,R:CupRenderer,G:CupMesh,C:CupShape,M:CupMechanics})',g);
const cache=Array.from({length:3},()=>new G.Mesh());
const sizes=[[966,636],[865,610],[648,511],[390,421],[375,270],[300,208],[672,465],[344,490],[424,301],[720,768],[305,190],[286,145],[245,408]];
let count=0;
function run(s,t,frames){
 const f=V.construct(s,t),n=f.shots.length;

 for(let sh of f.shots)G.build(cache[sh.idx],sh.a,sh.opt);
 for(let [w,h] of sizes){
    let i=0;
    const engine={
      canvas:{clientWidth:w,clientHeight:h},viewport(){},
      draw(a,cam,opts,rect){
         const sh=f.shots[i++];
         const mesh=cache[sh.idx];
         const c=cam(mesh),frame=R.view(c,rect[2]/rect[3]);
         const pos=mesh.v,N=mesh.top*G.width;
         let pad=1;
         for(let j=0;j<N;j+=G.width){
            if(pos[j+11]>.5)break;
            const x=pos[j]-frame.anchor[0],y=pos[j+1]-frame.anchor[1],z=pos[j+2]-frame.anchor[2];
            const rx=frame.basis3[0],ry=frame.basis3[1];
            pad=Math.min(pad,1-Math.abs(x*rx[0]+y*rx[1]+z*rx[2])*frame.inv[0],
                             1-Math.abs(x*ry[0]+y*ry[1]+z*ry[2])*frame.inv[1]);
         }
         const rec=[s.mode,s.choice,t,w,h,sh.idx,pad];
         if(!frames[s.mode]||frames[s.mode][6]>pad)frames[s.mode]=rec;
         count++;
         return frame;
      }
    };
    V.paint(s,engine);
 }
}
function scan(){
 let results={};
 for(let mode of [0,1,3,4,5,6,7]){
    for(let choice=0;choice<=V.limits[mode];choice++){
      const s={mode,choice,t:0,fit:0,pixel:1,finish:0,grid:false,gain:1,scale:4,yield:1,rate:1,sun:0,embed:true,clean:false,drag:{x:0,y:0,zoom:1},autoPose:true};
      V.initialise(s);
      if(mode===7){
        for(let i=0;i<5;i++){s.fit=i;s.t=.9;run(s,.9,results)}
      }else{
        for(let j=0;j<=40;j++){
           s.t=j/40;
           run(s,s.t,results);
        }
      }
    }
    if(!(results[mode]?.[6]>0.))throw Error('物体出框 '+results[mode]);
    console.log('最小边距',results[mode]?.map(x=>Number(x.toPrecision(6))).join(' '));
 }
 console.log('观察窗样本',count);
}
scan();
