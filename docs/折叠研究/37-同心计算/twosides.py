"""先看负刚度方向，再检查两侧的功和终形。另记足以改变判定的网格差异。"""
from fork import *
from spinstats import one, SPINS
from divide import PATHS
from growth import compare


def summary():
    SPINS.clear()
    SPINS.update(PATHS)
    rows=[]
    experiment(72,2,.435156,length=10.8)
    r=near()
    write('鞍点','文件 周向 每带 步长 取点初速 取点时间 取点角度 取点动能 迭代次数 取点到鞍点均方根 最大差 鞍点转角 势能 超出稳态势能 最大弹性角差 距原位 距转位 峰值残差 负特征值 刚体值绝对上限 最小正特征值 特征残差 完整修正最小主元 约束修正最小主元 负向差分 负向步进势能差 负向反向势能差 正向差分 正向步进势能差 正向反向势能差',[r])
    for speed in [-.001,.001,-.01,.01]:
        nm,d,t=branch(speed)
        rows.append(one(nm,d,t,speed))
    for n,speed,T in [(72,.435156,16.2),(72,.435547,16.2),(72,.445,10.8),(96,.445,10.8)]:
        nm,d,t=experiment(n,2,speed,length=T)
        rows.append(one(nm,d,t,speed))
    need([r[0] for r in rows]==list(PATHS))
    write('两侧输入','编号 周向 每带 步长 本段时长 第几次给速 速度增量 平动冲量 角冲量 先前总能 新增动能 末势能 末动能 外部阻尼 屈服耗散 面内阻尼 弯曲阻尼 能量差 速度重算动能差 记忆更新差 工具功差 塑性耗散差 质心偏移 逐步绝对功差和 最小累计角 最大累计角 末累计角 二波最小幅 最大弹性偏离 最大记忆变化 变化折痕数 距原态 距转向态 本段步数 轨迹',rows)
    compare()


def adjacent():
    rows=[]
    for n,step,lo,hi in [(72,.0075,.435156,.435547),(72,.00375,.434375,.435937),(96,.0075,.447813,.450625)]:
        w,x,y,m,q=prepare(n,2)
        for i,v in enumerate([lo,hi]):
            for t in (10.8,16.2):
                name,d,a=experiment(n,2,v,step,length=t)
                u,z=[align(w.p,d.X[-1],X)[0] for X in (x,y)]
                ok=min(u,z)<=.0005 and d.M[-1,2]<=1.e-5
                need(abs(d.P-m).max()<1.e-10 and abs(d.W).max()==0.)
                rows.append([n,step,v,t,u,z,d.M[-1,2],a[-1],int(ok),int(z<u) if ok else -1,name])
                if ok:
                    need((z<u)==bool(i))
                    break
            need(ok)
    write('相邻试速','周向 时间步 试速 终止时刻 距原位 距转位 末动能 末累计角 通过判定 转位 文件',rows)


if __name__=='__main__':
    summary()
    adjacent()
