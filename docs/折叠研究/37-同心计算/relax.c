/* 面内力使用两端应变的平均值。对段末位置做微分时，
   在中点切线以外还需要一项与本段形变梯度增量有关的矩阵。
   该项不对称。构造 LAPACK 一般带状存储，不改动内力。 */
#include <math.h>
#include <stddef.h>
#include <string.h>
#ifdef _WIN32
#define EXPORT __declspec(dllexport)
#else
#define EXPORT __attribute__((visibility("default")))
#endif
typedef struct { double x,y,z; } Vec;
static inline double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline Vec sub(Vec a,Vec b){return (Vec){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline Vec add(Vec a,Vec b){return (Vec){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline Vec lin(Vec a,double s,Vec b,double t){return (Vec){s*a.x+t*b.x,s*a.y+t*b.y,s*a.z+t*b.z};}
static inline double part(Vec a,int k){return k==0?a.x:(k==1?a.y:a.z);}

EXPORT double fill(int ndof,int b,const double *h,double *ab,int nt,
                 const int *T,const double *ref,const int *order,
                 const Vec *x,const Vec *dx,double mu,double lambda,double rate,Vec *g){
 double loss=0.;
 const int ld=3*b-2,base=2*b-2;
 for(int j=0;j<ndof;j++){
    double *a=ab+(ptrdiff_t)ld*j+base;
    const double *s=h+(ptrdiff_t)b*j;
    memcpy(a,s,sizeof(double)*b);
    const int start=(j<b?j:b-1);
    for(int i=1;i<=start;i++)a[-i]=s[i-(ptrdiff_t)b*i];
    for(int i=start+1;i<b;i++)a[-i]=0.;
 }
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
            double *slot=ab+(ptrdiff_t)col*ld+base+idx[i]-col;
            slot[0]+=.25*a[0]*z.x;
            slot[1]+=.25*a[0]*z.y;
            slot[2]+=.25*a[0]*z.z;
            slot[k]+=iso;
        }
    }
 }
 return loss;
}
