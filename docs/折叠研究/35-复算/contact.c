#include <stddef.h>
/* 局部点面和边边的最近距离、对数势和梯度。所有坐标以薄片中面为准。 */
#include <math.h>
#include <float.h>
#ifdef _WIN32
#define EXPORT __declspec(dllexport)
#else
#define EXPORT
#endif
typedef struct {double a,b,c;} V;
typedef struct {int type, id[4];} Stencil;
static inline V times(V a,double s){return (V){a.a*s,a.b*s,a.c*s};}
static inline V add(V a,V b){return (V){a.a+b.a,a.b+b.b,a.c+b.c};}
static inline V sub(V a,V b){return (V){a.a-b.a,a.b-b.b,a.c-b.c};}
static inline double dot(V a,V b){return a.a*b.a+a.b*b.b+a.c*b.c;}
static inline double square(V a){return dot(a,a);}
static inline V mix(V a,V b){return times(add(a,b),.5);}
static inline V cross(V a,V b){return (V){a.b*b.c-a.c*b.b,a.c*b.a-a.a*b.c,a.a*b.b-a.b*b.a};}
static inline double limit(double t){return t>1.?1.:t<0.?0.:t;}
typedef struct {double d2,w[4];V axis;} Closest;

/* 行列式接近零时先保留端点到线段的候选，无有效内点才使用它。 */
static inline void choice(Closest *h,V x,double a,double b,double c,double d){
    double f=square(x);
    if(f<h->d2){
        h->d2=f;h->w[0]=a;h->w[1]=b;h->w[2]=c;h->w[3]=d;h->axis=x;
    }
}
static inline Closest distance4(const V *x,int type){
    V p=x[0],q=x[1],s=x[2],t=x[3];
    Closest h;h.d2=DBL_MAX;
    if(type==0){
        V a=sub(s,q),b=sub(t,q),w=sub(p,q),c=cross(a,b);
        double den=square(c);
        if(den>1.e-28){
            double u=dot(cross(w,b),c)/den,v=dot(cross(a,w),c)/den;
            if(u>=0.&&v>=0.&&u+v<=1.){
                choice(&h,sub(sub(w,times(a,u)),times(b,v)),1.,u+v-1.,-u,-v);
                return h;
            }
        }
        double u=limit(dot(w,a)/square(a));
        choice(&h,sub(w,times(a,u)),1.,u-1.,-u,0.);
        double v=limit(dot(w,b)/square(b));
        choice(&h,sub(w,times(b,v)),1.,v-1.,0.,-v);
        a=sub(t,s);w=sub(p,s);
        u=limit(dot(w,a)/square(a));
        choice(&h,sub(w,times(a,u)),1.,0.,u-1.,-u);
    }else{
        V a=sub(q,p),b=sub(t,s),w=sub(p,s),c=cross(a,b);
        double den=square(c);
        if(den>1.e-28){
            double u=dot(cross(b,w),c)/den,v=dot(cross(a,w),c)/den;
            if(u>=0.&&v>=0.&&u<=1.&&v<=1.){
                choice(&h,sub(add(w,times(a,u)),times(b,v)),1.-u,u,v-1.,-v);
                return h;
            }
        }
        double v=limit(dot(w,b)/square(b));
        choice(&h,sub(w,times(b,v)),1.,0.,v-1.,-v);
        v=limit(dot(sub(q,s),b)/square(b));
        choice(&h,sub(sub(q,s),times(b,v)),0.,1.,v-1.,-v);
        double u=limit(-dot(w,a)/square(a));
        choice(&h,add(w,times(a,u)),1.-u,u,-1.,0.);
        u=limit(dot(sub(t,p),a)/square(a));
        choice(&h,add(sub(p,t),times(a,u)),1.-u,u,0.,-1.);
    }
    return h;
}

static inline int apart(const V *a,int type,V u,double h){
    int j=type+1;
    for(int v=0;v<j;v++)for(int w=j;w<4;w++)
        if(dot(sub(a[v],a[w]),u)<=h)return 0;
    return 1;
}

static inline int sweep(const V *a,const V *b,int type,double h,int cuts){
    V c[4];for(int k=0;k<4;k++)c[k]=mix(a[k],b[k]);
    Closest s=distance4(c,type);
    if(!(s.d2>h*h))return 0;
    double r=sqrt(s.d2)*h;
    if(apart(a,type,s.axis,r)&&apart(b,type,s.axis,r))return 1;
    if(cuts==0)return 0;
    return sweep(a,c,type,h,cuts-1)&&sweep(c,b,type,h,cuts-1);
}

/* 包围盒只用于剔除。求距离和检验运动都在三维中进行。 */
static inline double lo(double x,double y){return x<y?x:y;}
static inline double hi(double x,double y){return x>y?x:y;}
static inline int skip(const Stencil *s,const V *x,const V *y,double r){
    const int *i=s->id;
    const double *a=(const double *)x,*b=(const double *)y;
    int k=1+s->type;
    for(int m=0;m<3;m++){
        int j=3*i[0]+m;
        double e=a[j],f=a[j];
        if(y){e=lo(e,b[j]);f=hi(f,b[j]);}
        if(k==2){
            j=3*i[1]+m;e=lo(e,a[j]);f=hi(f,a[j]);
            if(y){e=lo(e,b[j]);f=hi(f,b[j]);}
        }
        int left=1,right=1;
        for(int u=k;u<4;u++){
            j=3*i[u]+m;
            if(a[j]>=e-r)left=0;
            if(a[j]<=f+r)right=0;
            if(y){
                if(b[j]>=e-r)left=0;
                if(b[j]<=f+r)right=0;
            }
            if(!left&&!right)break;
        }
        if(left||right)return 1;
    }
    return 0;
}

EXPORT int continuous(int n,const Stencil *s,const V *a,const V *b,double h,int depth){
    for(int k=0;k<n;k++){
        if(skip(s+k,a,b,h))continue;
        V p[4],q[4];
        for(int t=0;t<4;t++){
            p[t]=a[s[k].id[t]];q[t]=b[s[k].id[t]];
        }
        if(!sweep(p,q,s[k].type,h,depth))return k;
    }
    return -1;
}

/* phi = -K(d-d0)^2 log((d-h)/(d0-h))。d<=h 时不可行。 */
EXPORT int response(int n,const Stencil *s,const V *x,V *grad,double h,double d0,double K,
                    double *stats,double *detail){
    double energy=0.,reaction=0.,closest=DBL_MAX;
    int near=0,best=-1;
    for(int j=0;j<n;j++){
        if(!detail&&skip(s+j,x,NULL,d0))continue;
        int type=s[j].type;
        const int *id=s[j].id;
        V p[4];for(int k=0;k<4;k++)p[k]=x[id[k]];
        Closest q=distance4(p,type);
        double d=sqrt(q.d2),F=0.;
        if(d<closest){closest=d;best=j;}
        if(d<=h)return j;
        if(d<d0&&K>0.){
            double q1=d-d0,lg=log((d-h)/(d0-h));
            energy-=K*q1*q1*lg;
            F=K*(2.*q1*lg+q1*q1/(d-h));
            reaction+=F;near++;
            V b=times(q.axis,-F/d);
            for(int k=0;k<4;k++)grad[id[k]]=add(grad[id[k]],times(b,q.w[k]));
        }
        if(detail){
            detail[6*j]=d;detail[6*j+1]=F;
            for(int k=0;k<4;k++)detail[6*j+2+k]=q.w[k];
        }
    }
    stats[0]=energy;stats[1]=reaction;stats[2]=closest;stats[3]=near;stats[4]=best;
    return -1;
}
