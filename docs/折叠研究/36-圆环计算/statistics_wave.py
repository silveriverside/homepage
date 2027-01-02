"""速率、网格与初始条件。复算全部波数，区分未达到阈值与求解失败。"""
from speed import jobs
from witness import report
from workstep import *
from pathlib import Path
from collections import Counter


def read(group,job):
    name,mesh,rate,t,options=job
    order=options['order']
    result=[name,group,rate,order,t,mesh['n'],mesh['nr'],mesh.get('split','forward'),
            options.get('pattern','family'),options.get('amp',.02),options.get('seed',765)]
    if not Path(name+'.npz').exists():
        problem=Path(name+'.err').read_text(encoding='utf-8')
        return result+[problem]
    with np.load(name+'.npz') as f:
        meta=json.loads(str(f['meta']))
        need(all(meta[k]==v for k,v in {**mesh,**options}.items()))
        need(abs(meta['dt']*rate-1)<1.e-12 and t==meta['ramp'])
        p=rebuild(f['meta'])
        M=f['M']
        C=f['X'][:,p.center[:,0]]
        F=f['F']
        I=f['I']
    # 再用三阶协方差矩阵取法向，交叉检查旧的奇异值分解法。
    u=C-C.mean(axis=1,keepdims=True)
    e,A=np.linalg.eigh(u.transpose(0,2,1)@u)
    q=(u@A[:,:,:1])[:,:,0]
    rms=np.sqrt((q*q).mean(axis=1))
    size=np.ptp(q,axis=1)
    amp=2*abs(np.fft.rfft(q,axis=1))/p.n
    need(abs(rms-M[:,4]).max()<1.e-11 and abs(size-M[:,5]).max()<1.e-11)
    need(abs(amp[:,:F.shape[1]]-F).max()<1.e-11)
    amp[:,-1]*=.5
    mode=amp[:,2:].argmax(axis=1)+2
    # 0 和 1 分量也保留并检查。它们可能来自非匀速的面内运动。
    control=round((t+1.)*rate)
    out=result+['完成']
    for h in (.01,.025,.05):
        hit=np.flatnonzero(rms>h)
        if len(hit):
            i=hit[0]
            pair=np.sort(amp[i,2:])
            out.extend([M[i,0],mode[i],pair[-1]-pair[-2]])
        else:
            out.extend(['未达到']*3)
    for j in (control,-1):
        out.extend([mode[j],size[j],M[j,1]])
    active=rms>.01
    for k in (2,3,4):
        idx=np.flatnonzero(active&(mode==k))
        out.extend([len(idx),M[idx[0],0] if len(idx) else '-',M[idx[-1],0] if len(idx) else '-'])
    W=I[:,0].sum()
    out.extend([rms.max(),M[:,13].min(),M[:,14].max(),M[:,15].max(),amp[:,1].max(),
                amp[:,29:].max(),W,I[:,1].sum(),M[:,9].sum(),I[:,2].sum()/W,abs(I[:,2]).sum()/W])
    return out


def paired(case,low,high):
    # 同一网格，物理时刻相同，不作刚体旋转对齐。
    A=np.load(low+'.npz')
    B=np.load(high+'.npz')
    X=A['X']
    Y=B['X']
    r=(len(Y)-1)//(len(X)-1)
    need(r>=1 and len(Y[::r])==len(X) and abs(A['M'][:,0]-B['M'][::r,0]).max()<1.e-12)
    z=norm(X-Y[::r])
    v=abs(A['M'][:,5]-B['M'][::r,5])
    w=abs(A['M'][:,1]-B['M'][::r,1])
    return [case,low,high,np.sqrt((z*z).mean()),z.max(),v.max(),w.max(),v[-1],w[-1]]


def pairs():
    for t in (35,75,200):
        for code,rates in [('bdf',[80,160,320,640,1280,2560]),('dg',[640,1280] if t==35 else [160,320,640,1280])]:
            for a,b in zip(rates,rates[1:]):
                yield paired('时间加密',f'{code}-{a}-{t}',f'{code}-{b}-{t}')
        yield paired('积分器',f'dg-1280-{t}',f'bdf-2560-{t}')
        yield paired('剖分',f'dg-640-{t}',f'grid-72-4-check-{t}')


def study():
    out=[]
    for group in ('time','grid','small','strength','shape'):
        for job in jobs(group):
            row=read(group,job)
            out.append(row)
        print(group,len(out),flush=True)
    header='名称 组 每单位步数 方法 加载时长 周向 径向 剖分 初速形式 初速幅度 种子 结果'
    for h in ('01','025','05'):header+=f' 时刻{h} 波数{h} 前两项幅差{h}'
    header+=' 保持主波 保持高差 保持折角 末主波 末高差 末折角'
    for k in (2,3,4):header+=f' 波{k}节点数 波{k}首次 波{k}末次'
    header+=' 最大均方根 最小面积比 最大面积比 残差峰 一波最大 高频峰 外功 阻尼耗散 塑性耗散 相对净功差 逐步绝对功差比'
    report('折速与初值',header,out)
    report('积分对照','对照 粗 细 位置均方根误差 位置峰误差 高差峰误差 平均折角峰误差 末高差误差 末平均折角误差',pairs())
    for pat in ('family','noise'):
        for ramp in (.35,.75,2.):
            lines=[r for r in out if r[1]=='small' and r[8]==pat and r[4]==ramp]
            print(pat,ramp,len(lines),[dict(Counter(d[i] for d in lines)) for i in (13,16,19,21,24)])
    return out


if __name__=='__main__':study()
