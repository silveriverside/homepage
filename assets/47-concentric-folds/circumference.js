'use strict';
// 第六道的局部有向二面角。在网页实际显示的面片上复读，和面片一起随时间更新。
const Circumference=(()=>{
const {cross,dot,norm,get,rad,sub}=FoldRoom;
function actual(X,id){
   const [i,j,k,l]=CircleMemory.nodes[id];
   const p=get(X,i),axis=sub(get(X,j),p);
   const a=cross(axis,sub(get(X,k),p)),b=cross(sub(get(X,l),p),axis);
   return -Math.atan2(dot(axis,cross(b,a)),norm(axis)*dot(a,b))/rad;
}
function read(s,key,place){
   const q=Array.from({length:72},(_,i)=>actual(s.X,i));
   const p=CircleMemory.angles[key];
   if(!p||p.length!==72)throw Error('第六道的位置读数丢失');
   const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
   return {q,p,mean:mean(q),memory:mean(p),local:q[place],retained:p[place]};
}
function marker(view,i){
   const [a,b]=CircleMemory.nodes[i],u=view.view(view.s.a[a]),v=view.view(view.s.a[b]);
   return [(u[0]+v[0])*.5,(u[1]+v[1])*.5];
}
return {read,actual,marker};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Circumference;
