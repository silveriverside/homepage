"""重读固定的邻列。并排列出照片拟合、模型器件与网格变化。"""
from reread import *
from narrow_check import cases
from compare_lens import jobs

def check(source):
    readings=list(image_samples(source))
    with open('带宽邻列.csv','w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow('路径 分段 每带格数 积分法 步长 内部阻力时间 读法 可用列数 留出外缘 留出内孔 留出交界 邻列均差 邻列九成 第一圈 第二圈 第三圈 第四圈 第五圈 第六圈'.split())
        base=['fine-1200000-36']+[s for s,_ in jobs()]
        for name in base+[s for s,_ in cases()]:
            for group,d,p,i,z in report(name):
                if group!='加三列' or d.flip!=1:continue
                loc=frame(z.X[i],d.v)[0]
                for label,n,obs in readings:
                    pts=creases(p.P,loc,obs[:,0])
                    e=np.abs(pts-obs[:,1:])
                    need(np.all(np.isfinite(e)))
                    v=[name,p.n,p.h,p.order,p.step,p.tau_s,label,len(obs),d.test,d.inner,band_error(d)[0],e.mean(),np.quantile(e,.90),*e.mean(axis=0)]
                    writer.writerow(map(compact,v))
                    if label=='色差':print(name,np.round(v[8:],3),flush=True)
                break

if __name__=='__main__':check(sys.argv[1])
