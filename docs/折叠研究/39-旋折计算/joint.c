/* 延用圆环的薄片离散功与同心的面内黏性。空间导数按原有下三角次序累加到稀疏列。 */
#include <math.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#define EXPORT __declspec(dllexport)
#else
#define EXPORT __attribute__((visibility("default")))
#endif
typedef struct { double x,y,z; } Vec;
static inline Vec add(Vec a,Vec b){return (Vec){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline Vec sub(Vec a,Vec b){return (Vec){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline Vec mul(Vec v,double k){return (Vec){v.x*k,v.y*k,v.z*k};}
static inline Vec lin(Vec a,double k,Vec b,double q){return add(mul(a,k),mul(b,q));}
static inline double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline Vec cross(Vec a,Vec b){
 return (Vec){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};
}
static inline double part(Vec x,int i){return i==0?x.x:(i==1?x.y:x.z);}
static const Vec unit[3]={{1,0,0},{0,1,0},{0,0,1}};

/* 每对有连接的节点使用 3 × 3 块。查找表末行放各列的跨度。
   只在 Python 初始化时生成索引，计算期间通过函数参数传递。 */
static inline double* slot_for(double *h,const int *link,int n,int i,int j){
   const int col=j/3,row=i/3;
   const int k=link[col*n+row];
   return h+k+link[n*n+col]*(j%3)+(i%3);
}
static inline void store3(double *h,const int *link,int n,int i,int j,Vec w){
   if(i+2<j)return;
   double *v=slot_for(h,link,n,i,j);
   if(i>=j)v[0]+=w.x;
   if(i+1>=j)v[1]+=w.y;
   v[2]+=w.z;
}

/* 设三向量为 e,u,v，端点是中点加减 E,U,V。
   两个法向各分成关于时间的偶部和奇部。直接求两端相位的叉积与内积，
   避免先算出两个很接近的折角再做减法。 */
static inline double span(const Vec *x,const Vec *dx,const int *p){
    Vec e=sub(x[p[1]],x[p[0]]),u=sub(x[p[2]],x[p[0]]),v=sub(x[p[3]],x[p[0]]);
    Vec E=mul(sub(dx[p[1]],dx[p[0]]),.5);
    Vec U=mul(sub(dx[p[2]],dx[p[0]]),.5);
    Vec V=mul(sub(dx[p[3]],dx[p[0]]),.5);
    Vec A=add(cross(e,u),cross(E,U));
    Vec a=add(cross(e,U),cross(E,u));
    Vec B=add(cross(v,e),cross(V,E));
    Vec b=add(cross(v,E),cross(V,e));
    double l=.5*(sqrt(dot(add(e,E),add(e,E)))+sqrt(dot(sub(e,E),sub(e,E))));
    double d=dot(e,E)/l;
    double h=dot(A,B)+dot(a,b),k=dot(A,b)+dot(a,B);
    Vec J=add(cross(B,A),cross(b,a)),K=add(cross(B,a),cross(b,A));
    double L=l*h+d*k,M=l*k+d*h;
    double P=dot(e,J)+dot(E,K),Q=dot(e,K)+dot(E,J);
    return atan2(2.*(Q*L-P*M),L*L+P*P-M*M-Q*Q);
}
EXPORT double test_span(const Vec *x,const Vec *dx){
    const int p[4]={0,1,2,3};
    return span(x,dx,p);
}
static const double small=1.e-25;

/* 角度的中点梯度仅保留内力。将有限转角与线性功的差额
   分到扣除平移和绕中点构型转动之后的位移上。 */
static inline double phase_at(const Vec *x,const int *P){
   Vec e=sub(x[P[1]],x[P[0]]);
   Vec A=cross(e,sub(x[P[2]],x[P[0]])),B=cross(sub(x[P[3]],x[P[0]]),e);
   return atan2(dot(e,cross(B,A)),sqrt(dot(e,e))*dot(A,B));
}
static inline void angular_work(const Vec *x,const Vec *dx,const int *P,Vec *z,double dq){
    Vec u={0,0,0},v={0,0,0};
    double defect=span(x,dx,P);
    for(int j=0;j<4;j++){
       u=add(u,x[P[j]]);v=add(v,dx[P[j]]);
       if(j)defect-=dot(z[j],sub(dx[P[j]],dx[P[0]]));
    }
    if(fabs(defect)<1.e-18+1.e-14*fabs(dq))return;
    u=mul(u,.25);v=mul(v,.25);
    Vec W={0,0,0},r[4],d[4];
    double a=0,b=0,c=0,f=0,g=0,h=0;
    for(int j=0;j<4;j++){
        r[j]=sub(x[P[j]],u);d[j]=sub(dx[P[j]],v);
        W=add(W,cross(r[j],d[j]));
        const double i=r[j].x,k=r[j].y,l=r[j].z;
        a+=k*k+l*l; b-=i*k; c-=i*l; f+=i*i+l*l; g-=k*l; h+=i*i+k*k;
    }
    Vec A={a,b,c},B={b,f,g},C={c,g,h};
    const double det=dot(A,cross(B,C));
    if(!(det>1.e-35))return;
    Vec omega=mul((Vec){dot(W,cross(B,C)),dot(W,cross(C,A)),dot(W,cross(A,B))},1./det);
    double l2=0.;
    for(int j=0;j<4;j++){
        d[j]=sub(d[j],cross(omega,r[j]));
        l2+=dot(d[j],d[j]);
    }
    if(l2>1.e-25)for(int j=0;j<4;j++)z[j]=add(z[j],mul(d[j],defect/l2));
}

EXPORT int joint(int n,int nt,int nh,const Vec *x,const int *tri,const double *ref,
 const int *seam,const double *stiff,const double *rest,const int *order,
 double mu,double lambda,Vec *g,double *h,const int *link,double *energy,double *areas,double *angles,const double *memory,const Vec *dx,const Vec *end,const double *last_q,const double *last_k,const double *last_beta){
 const int d2=h!=NULL;
 memset(g,0,(size_t)n*sizeof(Vec));
 double stretch=0.,bend=0.,stored=0.,lost=0.;
 for(int t=0;t<nt;t++){
   const int *P=tri+3*t;
   const double *a=ref+7*t;
   const Vec e1=sub(x[P[1]],x[P[0]]),e2=sub(x[P[2]],x[P[0]]);
   Vec f0=lin(e1,a[3],e2,a[5]),f1=lin(e1,a[4],e2,a[6]);
   double uu=dot(f0,f0),vv=dot(f1,f1),uv=dot(f0,f1),det=uu*vv-uv*uv;
   if(!(det>small))return 1;
   areas[t]=sqrt(det);
   double p=.5*(uu-1.),q=.5*(vv-1.),s=.5*uv;
    /* F0、F1 两端的 Green 应变取平均。F 自身取中点。 */
   if(dx!=NULL){
      const Vec u=sub(dx[P[1]],dx[P[0]]),v=sub(dx[P[2]],dx[P[0]]);
      const Vec df0=lin(u,a[3],v,a[5]),df1=lin(u,a[4],v,a[6]);
      p+=.125*dot(df0,df0);
      q+=.125*dot(df1,df1);
      s+=.125*dot(df0,df1);
   }
   const double su=2*mu*p+lambda*(p+q),sv=2*mu*q+lambda*(p+q),sh=2*mu*s;
   const double area=a[0];
   stretch+=.5*area*(su*p+sv*q+2*sh*s);
   Vec w[3];int pos[3];
   for(int i=0;i<3;i++){
      const double u=a[1+i*2],v=a[2+i*2];
      Vec h0=lin(f0,(su*u+sh*v)*area,f1,(sh*u+sv*v)*area);
      g[P[i]]=add(g[P[i]],h0);
      if(d2){w[i]=lin(f0,u,f1,v);pos[i]=order[P[i]]*3;}
   }
   if(!d2)continue;
   for(int j=0;j<3;j++)for(int i=0;i<3;i++){
      if(pos[i]<pos[j])continue;
      double u=a[1+i*2],v=a[2+i*2],r=a[1+j*2],s2=a[2+j*2];
      double iso=u*(su*r+sh*s2)+v*(sh*r+sv*s2);
      double a1=mu*(u*r+v*s2);
      for(int k=0;k<3;k++){
         Vec c=lin(f0,a1*part(f0,k),f1,a1*part(f1,k));
         c=add(c,lin(w[j],mu*part(w[i],k),w[i],lambda*part(w[j],k)));
         store3(h,link,n,pos[i],pos[j]+k,mul(add(c,mul(unit[k],iso)),area));
      }
   }
 }
 for(int hix=0;hix<nh;hix++){
   const int *P=seam+4*hix;
   const Vec e=sub(x[P[1]],x[P[0]]);
   const Vec u=sub(x[P[2]],x[P[0]]),v=sub(x[P[3]],x[P[0]]);
   const Vec A=cross(e,u),B=cross(v,e);
   double l2=dot(e,e),a2=dot(A,A),b2=dot(B,B);
   if(!(l2>small&&a2>small&&b2>small))return 2;
   double l=sqrt(l2),al=dot(e,u)/l2,be=dot(e,v)/l2;
   double phi=atan2(dot(e,cross(B,A)),l*dot(A,B));
   angles[hix]=phi;
   double delta=phi-rest[hix],kk=stiff[hix],coeff=kk*delta;
   bend+=.5*coeff*delta;
   if(memory!=NULL && memory[3*hix]>0.){
      const double *m=memory+3*hix;
      const double extension=phi-m[1],limit=m[2];
      const double clamped=fmin(fmax(extension,-limit),limit);
      stored+=.5*m[0]*clamped*clamped;
      lost+=m[0]*limit*fabs(extension-clamped);
      coeff+=m[0]*clamped;
      if(fabs(extension)<limit)kk+=m[0];
   }
   double dq=0.;
   if(dx!=NULL){
      /* 线性改变角驱动和刚度。按两端转角线性变化精确积分力矩。
         kk 使用中点位置为变量的近似切线，只用于寻找平衡。 */
      const double q0=last_q[hix],q1=phase_at(end,P);
      const double r=last_k[hix],t=stiff[hix];
      dq=q1-q0;
      if(fabs(dq)>.70)return 4;
      coeff=((2.*r+t)*(q0-last_beta[hix])+(r+2.*t)*(q1-rest[hix]))/6.;
      kk=(r+2.*t)/3.;
      angles[hix]=q1;
      if(memory&&memory[3*hix]>0.){
         const double *m=memory+3*hix;
         const double lim=m[2],start=q0-m[1],stop=q1-m[1];
         if(fabs(stop)<=lim || fabs(dq)<1.e-14){
            coeff+=m[0]*(start+.5*dq);
            kk+=m[0];
         }else{
            const double cap=copysign(lim,stop);
            const double f=fmin(fmax((cap-start)/dq,0.),1.);
            coeff+=m[0]*(cap+.5*(start-cap)*f);
            kk+=m[0]*f*f;
         }
      }
   }
   Vec d[4]; int pos[4];
   d[2]=mul(A,l/a2);d[3]=mul(B,l/b2);
   d[1]=lin(d[2],-al,d[3],-be);
   d[0]=mul(add(d[1],add(d[2],d[3])),-1.);
   if(dx!=NULL)angular_work(x,dx,P,d,dq);
   for(int i=0;i<4;i++){
      g[P[i]]=add(g[P[i]],mul(d[i],coeff));
      if(d2)pos[i]=order[P[i]]*3;
   }
   if(!d2)continue;
   for(int k=0;k<3;k++){
      const Vec I=unit[k],zero={0,0,0},c=cross(e,I);
      Vec sum[4]={zero,zero,zero,zero};
      /* 先对后三个点微分。平移不改变转角，可补出第一列。 */
      for(int j=1;j<4;j++){
         Vec dA=j==1?cross(I,u):j==2?c:zero;
         Vec dB=j==1?cross(v,I):j==3?mul(c,-1.):zero;
         double ek=part(e,k)/l2,dl=j==1?ek:0.;
         double da=j==1?part(u,k)/l2-2.*al*ek:j==2?ek:0.;
         double db=j==1?part(v,k)/l2-2.*be*ek:j==3?ek:0.;
         Vec dd[4];
         dd[2]=lin(dA,l/a2,d[2],dl-2.*dot(A,dA)/a2);
         dd[3]=lin(dB,l/b2,d[3],dl-2.*dot(B,dB)/b2);
         dd[1]=add(lin(d[2],-da,d[3],-db),lin(dd[2],-al,dd[3],-be));
         dd[0]=mul(add(dd[1],add(dd[2],dd[3])),-1.);
         for(int i=0;i<4;i++){
            Vec contrib=lin(d[i],kk*part(d[j],k),dd[i],coeff);
            sum[i]=sub(sum[i],contrib);
            store3(h,link,n,pos[i],pos[j]+k,contrib);
         }
      }
      for(int i=0;i<4;i++)store3(h,link,n,pos[i],pos[0]+k,sum[i]);
   }
 }
 energy[0]=stretch;energy[1]=bend;energy[2]=stored;energy[3]=lost;
 return !isfinite(stretch+bend+stored+lost)?3:0;
}

EXPORT double extra(int n,const int *link,double *ab,int nt,
                 const int *T,const double *ref,const int *order,
                 const Vec *x,const Vec *dx,double mu,double lambda,double rate,Vec *g){
 double loss=0.;
 for(int t=0;t<nt;t++){
    const int *P=T+3*t;
    const double *a=ref+7*t;
    Vec e=sub(x[P[1]],x[P[0]]),f=sub(x[P[2]],x[P[0]]);
    Vec u=sub(dx[P[1]],dx[P[0]]),v=sub(dx[P[2]],dx[P[0]]);
    Vec F=lin(e,a[3],f,a[5]),G=lin(e,a[4],f,a[6]);
    Vec U=lin(u,a[3],v,a[5]),V=lin(u,a[4],v,a[6]);
    /* rate 是面内黏性时间除以本段时长。 */
    double su=0.,sv=0.,sh=0.;
    if(rate>0.){
       const double p=dot(F,U),q=dot(G,V),s=.5*(dot(F,V)+dot(G,U));
       su=rate*(2*mu*p+lambda*(p+q));
       sv=rate*(2*mu*q+lambda*(p+q));
       sh=rate*2*mu*s;
       loss+=a[0]*(su*p+sv*q+2.*sh*s);
    }
    U=lin(U,1.+2.*rate,F,4.*rate);
    V=lin(V,1.+2.*rate,G,4.*rate);
    Vec w[3],d[3];
    int idx[3];
    for(int i=0;i<3;i++){
        w[i]=lin(F,a[1+2*i],G,a[2+2*i]);
        d[i]=lin(U,a[1+2*i],V,a[2+2*i]);
        idx[i]=order[P[i]]*3;
        if(rate>0.){
             const double u=a[1+2*i],v=a[2+2*i];
             g[P[i]]=add(g[P[i]],lin(F,a[0]*(su*u+sh*v),G,a[0]*(sh*u+sv*v)));
        }
    }
    for(int i=0;i<3;i++)for(int j=0;j<3;j++){
        const double iso=.5*a[0]*(a[1+2*i]*(su*a[1+2*j]+sh*a[2+2*j])+
                                     a[2+2*i]*(sh*a[1+2*j]+sv*a[2+2*j]));
        const double g=mu*(a[1+2*i]*a[1+2*j]+a[2+2*i]*a[2+2*j]);
        for(int k=0;k<3;k++){
            Vec z=lin(F,g*part(U,k),G,g*part(V,k));
            z=add(z,lin(w[j],mu*part(d[i],k),w[i],lambda*part(d[j],k)));
            const int col=idx[j]+k;
            double *slot=slot_for(ab,link,n,idx[i],col);
            slot[0]+=.25*a[0]*z.x;
            slot[1]+=.25*a[0]*z.y;
            slot[2]+=.25*a[0]*z.z;
            slot[k]+=iso;
        }
    }
 }
 return loss;
}
