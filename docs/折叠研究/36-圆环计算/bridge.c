/* 距离、对数势和逐段分离沿用第 35 轮，另加活动组、稀疏梯度和二阶导数。
   编译时把第 35 轮的计算目录加入头文件搜索路径。 */
#include "contact.c"
EXPORT int shortlist(int n,const Stencil *all,const V *x,double range,Stencil *out){
   int count=0;
   for(int i=0;i<n;i++)if(!skip(all+i,x,NULL,range))out[count++]=all[i];
   return count;
}
EXPORT int barrier(int n,const Stencil *s,const V *x,V *grad,double h,double delta,double k,
                   double *stats,double *record,int cap){
    double U=0.,sum=0.,dmin=DBL_MAX;
    int count=0;
    for(int j=0;j<n;j++){
        if(skip(s+j,x,NULL,h+delta))continue;
        const int *idx=s[j].id;
        V p[4];for(int u=0;u<4;u++)p[u]=x[idx[u]];
        Closest q=distance4(p,s[j].type);
        double d=sqrt(q.d2);
        if(d<dmin)dmin=d;
        if(d<=h)return -1;
        double l=d-h,t=l-delta;
        if(t>=0.)continue;
        double lg=log(l/delta);
        double F=k*(2.*t*lg+t*t/l);
        double R=-k*(2.*lg+4.*t/l-t*t/(l*l));
        U-=k*t*t*lg;
        sum+=F;
        if(count==cap)return -2;
        double *v=record+count*15;
        v[0]=j;v[1]=F;v[2]=R;
        for(int i=0;i<4;i++){
            V a=times(q.axis,q.w[i]/d);
            grad[idx[i]]=sub(grad[idx[i]],times(a,F));
            v[3+i*3]=a.a;v[4+i*3]=a.b;v[5+i*3]=a.c;
        }
        count++;
    }
    stats[0]=U;stats[1]=sum;stats[2]=dmin;
    return count;
}
