"""使外圈起折的净工具功接近内圈起折的一条给定路径。"""
from batch import *
import csv

def match(side='outer',goal='mid-72-2-inner',base='mid-72-2-outer',cap=.0025):
    target=load(goal,False)
    ref=target.W.sum()
    records=[]
    mode=rebuild_plan(load(base,False))
    params=mode.args.copy()
    need(mode.seq==side)
    print('基准净功',ref,flush=True)
    def remember(name,d):
        conf=rebuild_plan(d)
        for key,val in params.items():
            if key!='peak':need(conf.args[key]==val,key+' 不同')
        peak=conf.peak
        scale=float(d.W.sum()/ref-1.)
        metrics=[peak,scale,name,d.W.sum(),np.maximum(d.W,0.).sum(),d.M[:,9].sum(),d.M[:,16].sum(),
                 d.M[:,17].sum(),d.M[:,18].sum(),d.M[-1,1],d.M[-1,2],np.sum(abs(d.M[:,10])),
                 np.mean(d.A[-1]),d.A[-1,-1],d.R[-1,-1],np.argmax(abs(d.F[-1,-1]))+2]
        print('试折',name,peak,'相对差',scale,flush=True)
        records.append(metrics)
    remember(base,load(base,False))
    for j in range(13):
        a,b=sorted([r for r in records if r[1]<0]),sorted([r for r in records if r[1]>=0])
        chosen=min(records,key=lambda x:abs(x[1]))
        if abs(chosen[1])<=cap:break
        if a and b:
            pairs=[(v,w) for v in a for w in b if v[0]<w[0]]
            need(pairs,'未找到可夹住目标的递增范围')
            v,w=min(pairs,key=lambda pair:pair[1][0]-pair[0][0])
            theta=v[0]+(w[0]-v[0])*np.clip(-v[1]/(w[1]-v[1]),.1,.9)
        else:
            theta=chosen[0]+(12. if chosen[1]<0 else -12.)
        theta=round(float(theta),5)
        need(15<theta<108 and all(t[0]!=theta for t in records),'超出试验范围')
        kw=dict(params,peak=theta)
        name='balance-'+side+'-'+str(round(theta*1.e5))
        batch([(name,kw)],resume=True,verbose=180)
        remember(name,load(name,False))
    chosen=min(records,key=lambda x:abs(x[1]))
    print('最终差',chosen[:5],flush=True)
    with open('等净功-'+side+'.csv','w',encoding='utf-8-sig',newline='') as f:
        wr=csv.writer(f)
        wr.writerow('目标角 与基准的相对差 路径 净功 正功分量和 负载阻力损耗 塑性损耗 面内速率损耗 转角速率损耗 末态势能 末态动能 逐步绝对功差 末态六圈平均折角 末态外圈折角 末态外折痕起伏 末态外折痕主波数'.split())
        for row in records:wr.writerow([format(a,'.12g') if not isinstance(a,str) else a for a in row])
    return chosen

if __name__=='__main__':match()
