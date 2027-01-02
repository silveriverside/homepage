from curvature import *
rows=[]
w=Well(copy_angle('C','detail'))
p=w.p
for lab in 'CD':
 Y=np.load('well-'+lab+'.npz')['Y']
 z=w.eval(Y)
 H=p.full(z.h)
 val,vec,defect,ok=w.eigen(Y,z)
 for mode,v in zip(['随机','低模态'],[np.random.default_rng(37).standard_normal(Y.size),vec[:,6]]):
    a=v/np.max(abs(v))
    b=a.reshape(Y.shape)
    rate=H@a
    def centered(h):
        q,r=(w.eval(Y+sign*h*b,False) for sign in [1.,-1.])
        return (q.g.ravel()-r.g.ravel())/(2*h)
    print(lab,'二阶项 %.6g %.6g'%(np.linalg.norm(rate),a@rate))
    for h in [1e-6,1e-5,1e-4,2e-4,4e-4,.001,.002,.003,.005]:
        approx=(4*centered(h)-centered(2*h))/3
        rows.append([lab,mode,h,np.linalg.norm(rate),a@rate,np.linalg.norm(approx-rate)/np.linalg.norm(rate),(a@approx)/(a@rate)-1.])
        print(h,'%.3g %.3g'%(np.linalg.norm(approx-rate)/np.linalg.norm(rate),(a@approx)/(a@rate)-1.))
write('差分步长','组 方向 步长 二阶导乘方向的模 二次型 向量相对误差 二次型相对差',rows)
