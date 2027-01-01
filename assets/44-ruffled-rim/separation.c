/* 线性时间插值三角形的分离测试。只报没有被分离轴排除的候选，不能把它们全算作碰撞。 */
#include <stdlib.h>
#include <math.h>
#ifdef _WIN32
#define PUBLIC __declspec(dllexport)
#else
#define PUBLIC
#endif
typedef struct { double x,y,z; } V;
typedef struct { int id; double low[3], high[3]; } Box;
static inline V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V mid(V a,V b){return (V){.5*(a.x+b.x),.5*(a.y+b.y),.5*(a.z+b.z)};}
static inline V cross(V a,V b){return (V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static int cmp(const void *a,const void *b){
 double x=((Box*)a)->low[0],y=((Box*)b)->low[0];
 return (x>y)-(x<y);
}
static inline int axis(const V *p,const V *q,V n,double gap){
 double a=dot(n,n);
 if(a<=1.e-30)return 0;
 double h=gap*sqrt(a);
 for(int j=0;j<2;j++){
    const V *x=j?q:p;
    double u=dot(x[0],n),v=dot(x[1],n),w=dot(x[2],n);
    double r=dot(x[3],n),s=dot(x[4],n),t=dot(x[5],n);
    if(!(fmax(u,fmax(v,w))+h<fmin(r,fmin(s,t))))return 0;
 }
 return 1;
}
static inline int separates(const V *p,const V *q,V n,double gap){
 if(axis(p,q,n,gap))return 1;
 return axis(p,q,(V){-n.x,-n.y,-n.z},gap);
}
static int overlap(V *p,V *q,double gap,int cuts){
 V r[6],e[6];
 for(int j=0;j<6;j++)r[j]=mid(p[j],q[j]);
 for(int j=0;j<6;j++)e[j]=sub(r[j%3==2?j-2:j+1],r[j]);
 V a=cross(e[0],e[1]),b=cross(e[3],e[4]);
 if(separates(p,q,a,gap)||separates(p,q,b,gap))return 0;
 for(int i=0;i<3;i++){
    if(separates(p,q,cross(a,e[i]),gap)||separates(p,q,cross(b,e[i+3]),gap))return 0;
    for(int j=3;j<6;j++)if(separates(p,q,cross(e[i],e[j]),gap))return 0;
 }
 if(cuts<=0)return 1;
 return overlap(p,r,gap,cuts-1)||overlap(r,q,gap,cuts-1);
}
/* 共一点时要求从该点引出的两对射线在过该点的平面两侧。
   共一边时令分界平面始终含这条边，比较另两个顶点的二次投影。
   以下分离不要求数值上的固定厚度。 */
static inline V plus(V x,V y){return (V){x.x+y.x,x.y+y.y,x.z+y.z};}
static inline V flip(V x){return (V){-x.x,-x.y,-x.z};}
static inline V unit(V x){
   double inv=1./sqrt(fmax(1.e-40,dot(x,x)));
   return (V){x.x*inv,x.y*inv,x.z*inv};
}
static inline int separates4(const V *p,const V *q,V n){
   double h=1.e-11*sqrt(dot(n,n));
   for(int j=0;j<4;j++)if(dot(p[j],n)<=h||dot(q[j],n)<=h)return 0;
   return 1;
}
static int point_pair(V *p,V *q,int cuts){
   V r[4],s[4];
   V sum=(V){0.,0.,0.};
   for(int j=0;j<4;j++){r[j]=mid(p[j],q[j]);s[j]=unit(r[j]);sum=plus(sum,s[j]);}
   if(separates4(p,q,sum))return 0;
   for(int i=0;i<3;i++)for(int j=i+1;j<4;j++){
      if(separates4(p,q,plus(s[i],s[j])))return 0;
      for(int k=j+1;k<4;k++){
         V z=cross(sub(s[i],s[j]),sub(s[i],s[k]));
         if(separates4(p,q,z)||separates4(p,q,flip(z)))return 0;
      }
   }
   if(!cuts)return 1;
   return point_pair(p,r,cuts-1)||point_pair(r,q,cuts-1);
}
static inline int positive(V a,V b,V p,V q){
   const double tol=1.e-15;
   return dot(a,p)>tol&&dot(b,q)>tol&&(dot(a,q)+dot(b,p)>2.*tol);
}
static int edge_pair(V *p,V *q,int cuts){
   V r[3];for(int k=0;k<3;k++)r[k]=mid(p[k],q[k]);
   V w=sub(unit(cross(r[1],r[0])),unit(cross(r[2],r[0])));
   V u=cross(p[0],w),v=cross(q[0],w);
   if(positive(u,v,p[1],q[1])&&positive(u,v,flip(p[2]),flip(q[2])))return 0;
   if(!cuts)return 1;
   return edge_pair(p,r,cuts-1)||edge_pair(r,q,cuts-1);
}
static inline int local_pair(const int *a,const int *b,const V *x,const V *y,int cuts){
   int ca[3],cb[3],common[3],na=0,nb=0,nc=0;
   for(int i=0;i<3;i++){
      if(a[i]==b[0]||a[i]==b[1]||a[i]==b[2])common[nc++]=a[i];else ca[na++]=a[i];
      if(b[i]!=a[0]&&b[i]!=a[1]&&b[i]!=a[2])cb[nb++]=b[i];
   }
   if(nc==0)return -1;
   if(nc==3||na!=nb)return 1;
   V p[4],q[4];
   V u=x[common[0]],v=y[common[0]];
   if(nc==2){
      p[0]=sub(x[common[1]],u);q[0]=sub(y[common[1]],v);
      p[1]=sub(x[ca[0]],u);q[1]=sub(y[ca[0]],v);
      p[2]=sub(x[cb[0]],u);q[2]=sub(y[cb[0]],v);
      return edge_pair(p,q,cuts);
   }
   for(int i=0;i<2;i++){
      p[i]=sub(x[ca[i]],u);q[i]=sub(y[ca[i]],v);
      p[i+2]=sub(u,x[cb[i]]);q[i+2]=sub(v,y[cb[i]]);
   }
   return point_pair(p,q,cuts);
}
PUBLIC int candidates(int nf,const int *T,const double *X,const double *Y,double gap,int cuts,int adjacent,int keep,int *out){
 const V *x=(const V*)X,*y=(const V*)Y;
 Box *all=(Box*)malloc(sizeof(Box)*nf);
 if(!all)return -1;
 for(int k=0;k<nf;k++){
    Box *d=all+k;d->id=k;
    for(int m=0;m<3;m++){
       double l=1.e30,h=-1.e30;
       for(int a=0;a<3;a++){
          int j=3*T[3*k+a]+m;
          l=fmin(l,fmin(X[j],Y[j]));h=fmax(h,fmax(X[j],Y[j]));
       }
       d->low[m]=l;d->high[m]=h;
    }
 }
 qsort(all,nf,sizeof(Box),cmp);
 int count=0;
 for(int i=0;i<nf;i++)for(int j=i+1;j<nf;j++){
    Box a=all[i],b=all[j];
    if(b.low[0]>a.high[0]+gap)break;
    if(b.low[1]>a.high[1]+gap||a.low[1]>b.high[1]+gap||
       b.low[2]>a.high[2]+gap||a.low[2]>b.high[2]+gap)continue;
    const int *s=T+3*a.id,*t=T+3*b.id;
    int near=local_pair(s,t,x,y,cuts);
    if(near==0||(!adjacent&&near==1))continue;
    V p[6]={x[s[0]],x[s[1]],x[s[2]],x[t[0]],x[t[1]],x[t[2]]};
    V q[6]={y[s[0]],y[s[1]],y[s[2]],y[t[0]],y[t[1]],y[t[2]]};
    if(near==1||overlap(p,q,gap,cuts)){
       if(count<keep){out[2*count]=a.id;out[2*count+1]=b.id;}
       count++;
    }
 }
 free(all);return count;
}
