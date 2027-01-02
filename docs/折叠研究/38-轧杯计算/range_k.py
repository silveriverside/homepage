from fit import *
if __name__=='__main__':
    for label in ('arc','lip'):
        for k in (1.6,2.,2.4,2.8,3.,3.15,3.4,3.6,4.,5.,5.99):
            p=fit_model(label,scale=k)
            A=np.asarray([measure(p,s).stats for s in CASES])
            print(label,round(k,2),p.u[1:].round(2),round(p.cost,2),'拟',A[:2].mean(0)[[1,4,6]].round(2),'另四张',A[2:].mean(0)[[1,4,6,9]].round(2),'仰角',np.rad2deg([v[1] for v in p.poses.values()]).round(1),flush=True)
            if k==3:Path(label+'3.json').write_text(json.dumps(dump(p)),encoding='utf8')
