"""保留近鞍点、近临界一对及对网格敏感的两条路径。"""
from spinoff import *
from fork import branch_name
PATHS={
  'ya':branch_name(-.001),'yb':branch_name(.001),
  'yc':branch_name(-.01),'yd':branch_name(.01),
  'ye':run_name(.435156,length=16.2),'yf':run_name(.435547,length=16.2),
  'yg':run_name(.445,length=10.8),'yh':run_name(.445,n=96,length=10.8)
}


if __name__=='__main__':
    SPINS.clear()
    SPINS.update(PATHS)
    for key in sys.argv[1:] or [*PATHS,'table']:
        if key=='table':sheet('两侧逐段检查.csv')
        else:build_path(key)
