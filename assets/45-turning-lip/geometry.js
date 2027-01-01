const V3={
 get(a,i){i*=3;return [a[i],a[i+1],a[i+2]]},
 plus:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
 minus:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
 scale:(p,k)=>[p[0]*k,p[1]*k,p[2]*k],
 mix:(a,b,t)=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t],
 inner:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 outer:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 len:p=>Math.hypot(p[0],p[1],p[2])
};
const {get,plus,minus,scale,mix,inner,outer,len}=V3;
const direction=x=>scale(x,1/Math.max(len(x),1e-16)),restrict=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=(a,b,x)=>{let t=restrict((x-a)/(b-a));return t*t*(3-2*t)};
const frameAxes=(z,u)=>{const x=direction(outer(u,z));return [x,direction(outer(z,x)),direction(z)]};
const localCoord=(p,B)=>B.map(axis=>inner(p,axis));
const radian=Math.PI/180;
function spun(vector,n,angle){
 const s=Math.sin(angle),c=Math.cos(angle);
 return plus(plus(scale(vector,c),scale(outer(n,vector),s)),scale(n,inner(n,vector)*(1-c)));
}
function orbit(B,dx,dy){
 let h=radian*dx,k=radian*dy,x=spun(B[0],B[1],h);
 return [x,spun(B[1],x,-k),spun(spun(B[2],B[1],h),x,-k)];
}
function focusFrame(m,vertices,topo,offset=0){
 const [a,b,c,d]=topo.e.map(i=>get(vertices,i));
 const u=minus(b,a),v=minus(d,c),w=minus(a,c),z=outer(u,v);
 const l2=inner(z,z),s=inner(outer(v,w),z)/l2,t=inner(outer(u,w),z)/l2;
 const weights=m===34?[.92,.58]:m===28?[.8,.07]:m===42?[.88,.31]:[.375,.215];
 const quality=ease(.17,.42,len(z)/(len(u)*len(v)))*ease(-.25,.06,Math.min(s,t,1-s,1-t));
 const S=weights[0]+quality*(s-weights[0]),T=weights[1]+quality*(t-weights[1]);
 const A=mix(a,b,S),B=mix(c,d,T);
 const axis=direction(plus(direction(u),direction(v)));
 const origin=plus(mix(A,B,.5),scale(axis,offset));
 const ref=m===34?[-.4,-.87,-.32]:[-.7,-.65,-.3];
 const axes=frameAxes(axis,ref);
 return {origin,axis,axes,A,B,s,t,h:inner(w,direction(z)),inRange:s>=0&&s<=1&&t>=0&&t<=1,
         ends:[a,b,c,d],quality};
}
function profile(pos,topo,{axis,origin}){
 let dist=new Float64Array(topo.v.length),segments=[],border=[];
 for(let i=0;i<dist.length;i++)dist[i]=inner(minus(get(pos,i),origin),axis);
 const T=topo.t;
 for(let i=0;i<T.length;i+=3){
    const points=[],colors=[];
    for(let j=0;j<3;j++){
       const a=T[i+j],b=T[i+(j+1)%3];
       if((dist[a]>0)===(dist[b]>0))continue;
       const s=dist[a]/(dist[a]-dist[b]);
       points.push(mix(get(pos,a),get(pos,b),s));
       const rr=(1-s)*topo.r[a]+s*topo.r[b],theta=(1-s)*topo.a[a]+s*topo.a[b];
       colors.push(ease(-.85,.85,(theta-132.27)-29*(rr-.952)));
    }
    if(points.length===2)segments.push([points[0],points[1],colors[0],colors[1],topo.i[i/3]]);
 }
 return segments;
}
function gateReading(a,t,mode){
 const entering=a.enters;
 const inside=entering.length===2&&t>entering[0]&&t<entering[1];
 let reaction=0;
 if(a.force){
    let x=t*a.sub,j=Math.floor(x);
    reaction=a.force[j]+(x-j)*(a.force[Math.ceil(x)]-a.force[j]);
 }
 return {inside,reaction};
}
