/* 三角薄片的内力核。Python 负责建网、增量极小化和时间推进。 */
#include <math.h>
#include <stddef.h>
#ifdef _WIN32
#define PUBLIC __declspec(dllexport)
#else
#define PUBLIC
#endif
typedef struct { double x,y,z; } Vec;
static inline Vec sub(Vec a,Vec b){return (Vec){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline Vec mul(Vec a,double b){return (Vec){a.x*b,a.y*b,a.z*b};}
static inline Vec cross(Vec a, Vec b){return (Vec){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline void axpy(Vec *a,double m,Vec b){a->x+=m*b.x;a->y+=m*b.y;a->z+=m*b.z;}
static inline double norm(Vec a){return sqrt(fmax(1.e-28,dot(a,a)));}
/* 固定当前应变与上一步的塑性变量，先把新塑性变量消去，再求位置梯度。 */
static inline double response(double e,double old,double y,double h,double weight,
                              double *state,double *energy,double *diss){
 const double q=e-(1.+h)*old;
 const double step=copysign(fmax(0.,fabs(q)-y)/(1.+h),q);
 const double now=old+step;
 const double elastic=e-now;
 *state=now;
 *energy += .5*weight*(elastic*elastic+h*now*now);
 *diss   += weight*y*fabs(step);
 return weight*elastic;
}
/* 每条边的四个点依次为两端与左右的对点。边界缺少第四点。
   base 的三列为原始长度、面积权、原始平均高。
   state 的四列为新的伸缩记忆、曲率记忆、对数伸长和当前离散曲率。
   terms 的六项依次为面内储能及塑耗、弯曲储能及塑耗、惯性项、驱动项。 */
PUBLIC void eval_shell(int n,int m,int nf,const int *F,const double *refA,const double *X,const int *ids,const double *base,const double *prior,
                       const double *param,const double *L,const double *flags,const double *cell,const double *tool,
                       double *deriv,double *state,double *terms){
 const Vec *x=(const Vec *)X,*load=(const Vec *)L;
 Vec *g=(Vec *)deriv;
 for(int j=0;j<6;j++)terms[j]=0.;
 for(int i=0;i<n;i++){
    Vec a=sub(x[i],load[2*i]),b=sub(x[i],load[2*i+1]);
    double wa=flags[2*i],wb=flags[2*i+1];
    terms[4]+=.5*wa*dot(a,a);terms[5]+=.5*wb*dot(b,b);
    g[i]=mul(a,wa);axpy(g+i,wb,b);
    const Vec nh=(Vec){tool[4*i],tool[4*i+1],tool[4*i+2]};
    const double offset=dot(b,nh),kn=tool[4*i+3];
    terms[5]+=.5*kn*offset*offset;
    axpy(g+i,kn*offset,nh);
 }
 /* 压缩下限附近加可微惩罚。三条边都有正长度，仍然可能压扁一个三角形。 */
 for(int t=0;t<nf;t++){
    const int i=F[3*t],j=F[3*t+1],k=F[3*t+2];
    const Vec a=sub(x[j],x[i]), b=sub(x[k],x[i]);
    const Vec c=cross(a,b);
    const double s=dot(c,c), t0=1.45*refA[t];
    /* 三角形主伸长过大或过小时加一层可逆的硬化，防止折痕集中在单个面。 */
    const double *m0=cell+4*t;
    if(m0[3]>0.){
       const double xx=m0[0],xy=m0[1],yy=m0[2];
       const double tr=xx*dot(a,a)+2.*xy*dot(a,b)+yy*dot(b,b),di=1./(4.*refA[t]*refA[t]);
       const double gap=sqrt(fmax(0.,tr*tr-4.*s*di));
       const double l=fmax(1.e-15,.5*(tr+gap)),r=fmax(1.e-15,.5*(tr-gap));
       if(l>1.3689||r<.6084){
          const double u=.5*log(l/fmin(1.3689,fmax(.6084,l)));
          const double v=.5*log(r/fmin(1.3689,fmax(.6084,r)));
          const double K=m0[3]*refA[t];
          terms[0]+=.5*K*(u*u+v*v);
          const double dt=gap>1.e-8?K*(u-v)/gap:.5*K*(u/l+v/r);
          const double dd=gap>1.e-8?K*(v/r-u/l)*di/gap:0.;
          const Vec da=cross(b,c),db=cross(c,a);
          Vec gj=mul(da,dd),gk=mul(db,dd);
          axpy(&gj,dt*xx,a);axpy(&gj,dt*xy,b);
          axpy(&gk,dt*yy,b);axpy(&gk,dt*xy,a);
          axpy(g+j,1.,gj);axpy(g+k,1.,gk);
          axpy(g+i,-1.,gj);axpy(g+i,-1.,gk);
       }
    }
    if(s<t0*t0){
       const double v=.5*log(fmax(1.e-28,s)/(t0*t0)), A=1.7*refA[t];
       terms[0]+=.5*A*v*v;
       const double r=A*v/fmax(1.e-28,s);
       const Vec jv=cross(b,c), kv=cross(c,a);
       axpy(g+j,r,jv); axpy(g+k,r,kv);
       axpy(g+i,-r,jv); axpy(g+i,-r,kv);
    }
 }
 for(int b=0;b<m;b++){
    const int i=ids[4*b],j=ids[4*b+1],k=ids[4*b+2],l=ids[4*b+3];
    const double rest=base[3*b],area=base[3*b+1],height=base[3*b+2];
    const Vec e=sub(x[j],x[i]);
    const double len=norm(e),inv=1./len,en=log(len/rest);
    double *out=state+4*b;
    double force=response(en,prior[2*b],param[1],param[2],param[0]*area,out,terms,terms+1)*inv*inv;
    axpy(g+j,force,e);axpy(g+i,-force,e);
    out[2]=en;out[1]=out[3]=0.;
    if(l<0)continue;
    const Vec p=sub(x[k],x[i]),q=sub(x[l],x[i]);
    const Vec a=cross(e,p),d=cross(q,e);
    double bend=atan2(dot(e,cross(a,d))*inv,dot(a,d))/height;
    out[3]=bend;
    double moment=response(bend,prior[2*b+1],param[4],param[5],param[3]*area,out+1,terms+2,terms+3)/height;
    const double t=fmax(0.,fabs(bend)*height-1.95);
    if(t>0.){terms[2]+=.5*area*.26*t*t;moment+=copysign(area*.26*t,bend);}
    const double r=dot(e,p)*inv*inv,s=dot(e,q)*inv*inv;
    const Vec gk=mul(a,-moment*len/fmax(1.e-27,dot(a,a))),gl=mul(d,-moment*len/fmax(1.e-27,dot(d,d)));
    axpy(g+k,1.,gk);axpy(g+l,1.,gl);
    axpy(g+i,r-1.,gk);axpy(g+i,s-1.,gl);
    axpy(g+j,-r,gk);axpy(g+j,-s,gl);
 }
}
