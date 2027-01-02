"""第二个时间轴只用于假想的更换记忆实验。绝不拼入从平纸开始的十三条路径。"""
import tracks as tracks
from tracks import *
from audit import inspect

TESTS={'aa':'after-A-A','ab':'after-A-B','bb':'after-B-B','ba':'after-B-A',
       'cc':'after-C-C','cd':'after-C-D','dd':'after-D-D','dc':'after-D-C',
       'aw':'after-A-wipe','bw':'after-B-wipe'}

def export(all_keys):
    out=[]
    for key in all_keys:
        name=TESTS[key]
        q=load(name)
        inspect(q)
        need(abs(q.W).max()==0. and abs(q.P-q.P[:1]).max()<1.e-10)
        need(q.M[-1,0]==5.4 or abs(q.M[-1,0]-5.4)<1.e-12)
        out.append(make(key,name))
    if len(out)!=len(TESTS):return
    with open('交换逐段检查.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('标识 算例 求解节点数 保留帧数 字节 最大位置偏差 最大局部角差 最大每圈平均角差 面间间隙 原轨迹待核段数 原轨迹待核对数 原面积下界 原面积上界 呈现待核段数 呈现待核对数 呈现面积下界 呈现面积上界'.split())
        for row in out:w.writerow([v if isinstance(v,str) else format(v,'.12g') for v in row])

if __name__=='__main__':export(sys.argv[1:] or TESTS.keys())
