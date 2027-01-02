"""从交付文件只读折面参数。可单独重建其中一张，或接现有原始求解结果重读回放。"""
import argparse
from pathlib import Path
import sys
import json
import re

root=Path(__file__).resolve().parent
if (root.parent/'37-同心计算').is_dir():
    sys.path[:0]=[str(root),str(root.parent/'37-同心计算'),str(root.parent/'36-圆环计算'),str(root.parents[2]/'assets'/'44-ruffled-rim')]

from slices import *
from joints import Joint


def packet(directory,code):
    need(re.fullmatch(r'([df]\d\d|[nur]\d+_\d+)',code) is not None,code)
    raw=(Path(directory)/(code+'.js')).read_text('utf8').strip()
    header='globalThis.fold_'+code+'='
    need(raw.startswith(header) and raw.endswith(';'))
    return json.loads(raw[len(header):-1])


def check_mesh(raw,code):
    meta=raw['meta']
    cfg=meta['cfg']
    f=figure(**cfg)
    e=f.H[f.fold|f.core,:2]
    need(len(chains(f))==cfg['m'] and f.gap<1.e-10 and f.stretch<1.e-10)
    cur,_,_=mesh(f.x,f.tri,f.edge,e,f.y)
    for k in ('loci','edges'):
        a,b=[zlib.decompress(base64.b64decode(r[k])) for r in [cur,raw]]
        need(a==b,code+' 的几何或拓扑有出入')
    need(all(raw[k]==cur[k] for k in ['faces','vertices','crease','rim','scale']))
    print('构形',code,len(f.x),len(e),'接缝',f.gap,'边长差',f.stretch,flush=True)
    return f


def source_data(directory,code,solve=False,method='same'):
    raw=packet(directory,code)
    meta=raw['meta']
    cfg=meta['cfg']
    f=check_mesh(raw,code)
    need(meta['kind']=='motion')
    p=Sheet(f)
    a=Action(p,**meta['solver'])
    name=meta['origin']
    if solve:
        algorithm=Viscous
        if name.startswith(('rim','dense','linked-')):algorithm=Linked
        if name.startswith(('joint-','jrim')):algorithm=Joint
        if method!='same':
            algorithm=dict(band=Viscous,linked=Linked,joint=Joint)[method]
            name=method+'-repeat-'+name
        print('计算',code,name,algorithm.__name__,a.opts,flush=True)
        if Path(name+'.npz').exists():raise FileExistsError('已有同名求解文件，请换空目录或改用 --read')
        runpiece(a,name,solver=algorithm,verbose=30)
    d=load_data(p,a,name)
    return p,a,cfg,name,d,raw


def angular_matrix(p,X):
    return np.array([p.piece.angles(x)[p.crease] for x in X])


def rebuild(directory,code,method):
    p,a,cfg,name,d,raw=source_data(directory,code,True,method)
    s=analysis(p,a,d)
    meta=raw['meta']
    row=release(p,cfg,a,d,code,name,s,dict(gamma=p.piece.c.gamma,originShape=meta['originShape']))
    # 另一个实现或机器平台可能用不同的时间细分。只在共同的观察时刻比数据列。
    time=np.array(raw['times'])
    table=np.frombuffer(zlib.decompress(base64.b64decode(raw['table'])),dtype='<f8').reshape(len(time),16)
    r=d.index
    grid=d.M[r,0]
    idx=np.searchsorted(time,grid-1.e-10)
    need(np.max(abs(time[idx]-grid))<1.e-9)
    err=np.abs(table[idx]-s[r,1:]).max(axis=0)
    print('同刻各列误差上限',code,err,flush=True)
    return row


def read(directory,code):
    p,a,cfg,name,d,raw=source_data(directory,code)
    decoded=np.fromfile(code+'.coords',dtype='<f8').reshape(len(d.X),-1)
    need(decoded.shape[1]==3*p.N+16)
    X=decoded[:,:-16].copy().reshape(d.X.shape)
    v=decoded[:,-16:]
    diag=analysis(p,a,d)
    dv=abs(v-diag[:,1:]).max()
    shift=norm(X-d.X).max()
    offset=np.rad2deg(abs(angular_matrix(p,X)-d.Q)).max()
    need(shift<.0001801 and dv<.000001 and offset<.0851)
    keep=raw['frames']
    err=np.max(norm(X[keep]-d.X[keep]))
    need(err<8.67e-8)
    # 复查的是浏览器实际播放的线性段，直接从网页解码得到两端坐标。
    lo,hi=[measure(p,Y,need_gap=.0005,stop=False) for Y in (d.X,X[keep])]
    for test in [lo,hi]:
        need(test[3]==test[4]==0 and test[-2]>.65 and test[-1]<1.35,'间隙或面积存疑')
    print('逐帧',code,len(X),'位置',round(shift,8),'折角',round(offset,6),'表格',dv,flush=True)
    js=[np.argmin(abs(d.M[:,0]-t)) for t in (a.off,a.free,a.end)]
    stat=[code,name,len(d.X),len(keep),p.N,len(p.T),len(p.crease),float(shift),float(offset),
          *map(float,lo[-2:]),*map(float,hi[-2:]),float(abs(d.M[:,10]).sum()),float(diag[-1,12]),
          float(diag[-1,9]),float(diag[:,3].max())]
    for j in js:stat.extend(map(float,diag[j,[1,2,5,6,7]]))
    stat.append(len((Path(directory)/(code+'.js')).read_text('utf8').encode('utf8')))
    Path('take-'+code+'.json').write_text(json.dumps(stat,ensure_ascii=False),encoding='utf8')
    return [code,len(X),shift,offset,dv,err]


def directory_codes(folder):
    return sorted(p.stem for p in folder.glob('*.js') if re.fullmatch(r'([df]\d\d|[nur]\d+_\d+)',p.stem))


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('codes',nargs='*')
    parser.add_argument('--folder',type=Path,default=root.parents[2]/'assets'/'49-spiral-creases')
    parser.add_argument('--method',default='same',choices=['same','band','joint','linked'])
    runs=parser.add_mutually_exclusive_group()
    runs.add_argument('--read',action='store_true')
    runs.add_argument('--solve',action='store_true')
    args=parser.parse_args()
    items=args.codes or directory_codes(args.folder)
    keys=[k for k in items if not k.startswith('f')]
    if args.read:
        rows=[read(args.folder,k) for k in keys]
        with open('逐帧读回.csv','w',encoding='utf-8-sig',newline='') as f:
            t=csv.writer(f)
            t.writerow('页面 求解帧数含起点 最大位置误差 最大折角误差 最大统计量误差 存帧位置量化误差'.split())
            t.writerows(rows)
        print(len(rows),'条，共',sum(row[1] for row in rows),'次')
        collect_table(keys)
    elif args.solve:
        for k in keys:rebuild(args.folder,k,args.method)
    else:
        for k in items:check_mesh(packet(args.folder,k),k)

if __name__=='__main__':main()
