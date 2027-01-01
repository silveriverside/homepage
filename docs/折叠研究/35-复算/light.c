/* 以网格上的小圆片近似两侧环境光的遮挡。只参与整器显示。 */
#include <math.h>
#ifdef _WIN32
#define EXPORT __declspec(dllexport)
#else
#define EXPORT
#endif
EXPORT void visibility(int n,const double *x,const double *a,double *out){
    for(int i=0;i<n;i++){
        const double *v=x+i*3,*b=a+i*4;
        for(int j=i+1;j<n;j++){
            const double *y=x+j*3,*c=a+j*4;
            double s=y[0]-v[0],t=y[1]-v[1],u=y[2]-v[2];
            double d=s*s+t*t+u*u;
            if(d>1.)continue;
            double ni=b[0]*s+b[1]*t+b[2]*u;
            double nj=-(c[0]*s+c[1]*t+c[2]*u);
            double m=0.3183098861837907*(1.-d)*(1.-d)/
                ((d+0.000001)*(d+.154*(b[3]+c[3])));
            double g=fabs(ni*nj)*m;
            out[2*i+(ni<0.)]+=g*c[3];
            out[2*j+(nj<0.)]+=g*b[3];
        }
    }
}
