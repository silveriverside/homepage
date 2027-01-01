"""按依赖顺序生成正式表格。需要 34 轮 8 份原始输入，详见复算说明。"""
import argparse
import os
from pathlib import Path
import subprocess
import sys

# 在独立的空工作目录运行，原始输入放在 FOLD_BASE 中。
root=Path(__file__).resolve().parent
rings=(26,28,34,42)


def execute(script,*args):
    command=[sys.executable,str(root/script),*map(str,args)]
    print(' '.join(command[1:]),flush=True)
    subprocess.run(command,check=True)


def generate():
    execute("test_contact.py")
    execute("fit_test.py",*rings)
    for a in rings:
        for b in rings:
            for r in range(2):
                execute("matrix.py",a,b,r,2)
    for r in range(2):
        for a,b,mode,center,fixed in [
                (34,26,"both",133,0),(26,34,"both",133,0),(34,26,"target",133,0),
                (34,26,"finish",133,0),(34,26,"both",313,0),(34,26,"both",133,1)]:
            execute("splice.py",a,b,r,2,mode,1,center,fixed)
        for where in ("sheet","guide","both","fixed","dual"):
            execute("force.py",r,where,26,2)
        for keep in (0,1):
            execute("matched.py",r,keep)
        for n in (1,4):
            execute("force.py",r,"sheet",26,n)
        for params in [(.001,.006,.1,"-thin"),(.005,.006,.1,"-thick"),(.003,.003,.1,"-short"),
                       (.003,.009,.1,"-long"),(.003,.006,.025,"-soft"),(.003,.006,.4,"-hard")]:
            execute("force.py",r,"sheet",26,2,*params)


def analyse():
    execute("timeline.py",*[n+"-*.npz" for n in ("both","linear","target","finish","sheet","guide","fixed","dual","sham")])
    execute("timing.py")
    execute("verify_reaction.py","sheet-26-*.npz")
    execute("closest.py","linear-26-28-*.npz","sheet-26-*.npz")
    execute("rows.py")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--tables-only",action="store_true",help="已有完整轨迹时单独复算表格")
    a=p.parse_args()
    if not a.tables_only:
        if any(Path.cwd().glob("*.npz")):
            raise ValueError("计算目录已有结果，请改用空的输出目录")
        generate()
    analyse()
