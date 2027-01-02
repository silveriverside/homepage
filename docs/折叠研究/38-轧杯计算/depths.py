from fit import *
def compare(view,kinds,depths):
    for kind in kinds:
        for beta in depths:
            z=fit_model(kind,view,perspective=beta)
            stats=np.asarray([measure(z,s).stats for s in CASES])
            inFit=np.array([key in view for key in CASES])
            miss=stats[~inFit] if np.any(~inFit) else stats
            print(view,kind,beta,'代价',round(z.cost,2),'参数',z.u.round(3),'另读',miss.mean(0)[[1,4,6,9]].round(2),flush=True)
if __name__=='__main__':
    for view in ('af',CASES):
        compare(view,['arc','round','edge'],[0.,.075,.15,.235,.30])
