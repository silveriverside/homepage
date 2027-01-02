"""周向记忆移位前后，逐段检查面积和三角形对。"""
from matchfield import *
from readangle import cases2
from review import measure


def jobs():
    for x,op,i in cases2():
        yield 'anglefield-'+x+'-'+op+('+'+str(i) if i else '')
    for mode,x in design():
        yield f'matched-{mode}-{x}'


def review(name,reuse=False):
    d=load(name)
    p=rebuild_plan(d).P
    path=Path('area-'+name+'.json')
    if reuse and path.is_file():
        r=json.loads(path.read_text(encoding='utf-8'))
        need(r[:2]==[name,len(d.X)-1])
    else:
        q=measure(p,d.X,need_gap=.002)
        r=[name,len(d.X)-1,*[float(v) for v in q]]
        path.write_text(json.dumps(r),encoding='utf-8')
    print(name,r[1],int(r[6]),r[-2],r[-1],flush=True)
    return r


def save_csv():
    rows=[review(k,True) for k in jobs()]
    with open('记忆区间.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('轨迹 段数 间隙 首段 末段 待查段数 待查对数 首例甲 首例乙 面积比下界 面积比上界'.split())
        for r in rows:w.writerow([x if isinstance(x,str) else format(x,'.12g') for x in r])
    print('总计',len(rows),sum(r[1] for r in rows),'对',sum(r[6] for r in rows),'面积',min(r[-2] for r in rows),max(r[-1] for r in rows))
    need(all(r[-2]>.6 and r[6]==0 for r in rows))


if __name__=='__main__':
    if len(sys.argv)<2:save_csv()
    else:
        a,b=map(int,sys.argv[1:3])
        for name in list(jobs())[a::b]:review(name)
