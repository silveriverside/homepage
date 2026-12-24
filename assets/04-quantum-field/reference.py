#!/usr/bin/env python3
"""φ⁴ 晶格场论的独立参考实现（numpy）。

与页面里的 GPU 实现刻意不同：
  * 提案分布用高斯（GPU 用均匀分布）；
  * ΔS 由作用量定义逐项相减得到（GPU 用因式分解后的公式）；
  * 随机数来自 numpy 的 PCG64。
两者的平衡态观测量应当一致。

用法: python3 tools/qf-reference.py '{"N":64,"m2":0.35,"lam":1,"burn":1500,"sweeps":16000}'
"""
import json
import sys

import numpy as np


def run(N, m2, lam, burn, sweeps, seed=12345, sigma=0.6):
    rng = np.random.default_rng(seed)
    if m2 < 0:
        phi = np.full((N, N), np.sqrt(-m2 / lam)) + rng.normal(0.0, 0.3, (N, N))
    else:
        phi = np.zeros((N, N))
    ii, jj = np.meshgrid(np.arange(N), np.arange(N), indexing="ij")
    masks = [((ii + jj) % 2) == p for p in (0, 1)]

    def local(p, nb):
        # 单点作用量：d·φ² − φ·Σφ_n + ½m²φ² + ¼λφ⁴，d = 2
        return (2.0 + 0.5 * m2) * p * p - p * nb + 0.25 * lam * p ** 4

    acc = tot = 0
    blocks, cur, bc = [], np.zeros(3), 0
    for sw in range(burn + sweeps):
        for mask in masks:
            nb = np.roll(phi, 1, 0) + np.roll(phi, -1, 0) + np.roll(phi, 1, 1) + np.roll(phi, -1, 1)
            prop = phi + rng.normal(0.0, sigma, (N, N))
            dS = local(prop, nb) - local(phi, nb)
            ok = mask & (rng.random((N, N)) < np.exp(-np.maximum(dS, 0.0)))
            phi = np.where(ok, prop, phi)
            acc += int(ok.sum())
            tot += int(mask.sum())
        if sw >= burn:
            cur += np.array([(phi ** 2).mean(), (phi ** 4).mean(), np.abs(phi).mean()])
            bc += 1
            if bc == 100:
                blocks.append(cur / bc)
                cur, bc = np.zeros(3), 0
    blocks = np.array(blocks)
    mean = blocks.mean(0)
    sd = blocks.std(0, ddof=1) / np.sqrt(len(blocks))
    return dict(
        phi2=[float(mean[0]), float(sd[0])],
        phi4=[float(mean[1]), float(sd[1])],
        abs=[float(mean[2]), float(sd[2])],
        acc=acc / tot,
        blocks=len(blocks),
    )


if __name__ == "__main__":
    print(json.dumps(run(**json.loads(sys.argv[1]))))
