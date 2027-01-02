"""拆开动作、离散和扰动。避免只保留显眼的反转。"""
import across,lift,compare_lens
from batch import tasks,SEQS
from catalog import summary
from widths import ranking,Path


def panels():
    yield '起折',[(m+'-72-2-'+a,{}) for m in ('arc','mid') for a in SEQS[:2]]
    for key,name in [('release','工具'),('time','时间'),('grid','网格')]:
        yield name,list(tasks(key))
    yield '放开',list(lift.cases())
    yield '起速',list(lift.noise())
    yield '再加密',list(across.jobs())


def export(wait=False,short=False):
    files=[(section,s) for section,group in panels() for s,opts in group]
    done=[(g,s) for g,s in files if Path(s+'.npz').exists()]
    missing=[s for g,s in files if (g,s) not in done]
    print('已有',len(done),'缺少',missing,flush=True)
    if wait and missing:raise ValueError('算例不齐')
    if len(set(f for _,f in files))!=len(files):raise ValueError('出现重复')
    summary('复查分组.csv' if wait and not short else '暂存分组.csv',done,not short)


def lens():
    names=['fine-1200000-36']+[a for a,b in compare_lens.jobs()]
    ranking(names,'积分与照片.csv')
    summary('照片动力学.csv',[('积分',s) for s in names])


if __name__=='__main__':
    import sys
    if 'lens' in sys.argv:lens()
    else:export('full' in sys.argv,'quick' in sys.argv)
