"""把速度试验导出成可复读的时间段。第二次初动前的数据只保存一份。"""
from tracks import *
from crest import ok_name
from pathlib import Path


def run_name(speed,n=72,h=2,length=5.4,step=.0075):
    return ok_name(n,h,speed,step,'box','check',.8,length,None)


SPINS={
  'xa':run_name(.4),'xb':run_name(.7),'xc':run_name(-.7),'xd':run_name(1.),
  'xe':run_name(.7)+'-again-70000','xf':run_name(.7)+'-again--70000',
  'xg':run_name(.7,96),'xh':run_name(.7)+'-again-0',
  'xi':run_name(.4,length=10.8),'xj':run_name(.45,length=10.8)
}


def fields_of(d,p):
    v,z=rim(d,p)
    amp=abs(z[:,2])
    need(amp.min()>.01)
    peak=-.5*np.unwrap(np.angle(z[:,2]))
    phase=np.rad2deg(peak-peak[0])
    mem=np.rad2deg(abs(d.P-d.P[0]).max(axis=(1,2)))
    dev=np.rad2deg(abs(d.C-d.P).max(axis=(1,2)))
    n=(np.max(abs(d.P-d.P[0]),axis=0)>1.e-9).sum()
    return peak[0],phase,amp,mem,dev,n


def build_path(key):
    name=SPINS[key]
    row=make(key,name,check=True,accuracy=.055)
    d=load(name)
    plan=rebuild_plan(d)
    phi,s,a,m,q,n=fields_of(d,plan.P)
    # 屈服门槛、塑性角变化、沿材料圆周的展开角。0.00001° 量化。
    file=Path('viewer',key+'.js')
    root='globalThis.pleat_'+key+'='
    spec=json.loads(file.read_text(encoding='utf-8').strip()[len(root):-1])
    spec['spin']=dict(first=float(phi*180/np.pi),series=np.rint(1.e5*np.stack((s,m,q))).astype(int).tolist())
    file.write_bytes((root+json.dumps(spec,separators=(',',':'))+';\n').encode('utf-8'))
    row[4]=file.stat().st_size
    row.extend([phi*180/np.pi,a.min(),s.min(),s.max(),s[-1],q.max(),m.max(),int(n)])
    Path('row-'+key+'.json').write_text(json.dumps(row,default=float),encoding='utf-8')
    print('读角',key,'初',round(phi*180/np.pi,3),'峰转角',s.round(2)[::max(1,len(s)//10)],'末',s[-1],'记忆',m.max(),n,flush=True)


def sheet(path='换向逐段检查.csv'):
    with open(path,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('标识 算例 求解节点数 保留帧数 字节 最大位置偏差 最大局部角差 最大每圈平均角差 面间间隙 原轨迹待核段数 原轨迹待核对数 原面积下界 原面积上界 呈现待核段数 呈现待核对数 呈现面积下界 呈现面积上界 二波初始方位 最小波幅 最小累计角 最大累计角 末累计角 最大弹性偏离 最大塑性变化 改写折痕数'.split())
        for k in SPINS:
            row=json.loads(Path('row-'+k+'.json').read_text(encoding='utf-8'))
            need(row[1]==SPINS[k])
            w.writerow([v if isinstance(v,str) else format(v,'.12g') for v in row])


if __name__=='__main__':
    for key in sys.argv[1:] or [*SPINS,'table']:
        if key=='table':sheet()
        else:build_path(key)
