#!/usr/bin/env python3
"""φ⁴ 晶格场论：相变点的双向扫描（降温 / 升温）。

对称相在有限晶格上会保持亚稳直到「失稳点」才雪崩到破缺相（降温方向），
破缺相则一直稳定到真正的热力学临界点附近才消失（升温方向）。
两个方向之间是回滞区。本脚本给出两个方向上的 ⟨|φ|⟩、⟨φ²⟩、Binder 累积量 U。

用法: python3 tools/qf-scan.py [N] [lam]
"""
import sys

import numpy as np


def massless_sum(N):
    k = 2 * np.pi * np.arange(N) / N
    s = 4 * np.sin(k / 2) ** 2
    d = s[:, None] + s[None, :]
    return float((1.0 / d[d > 0]).sum() / (N * N))      # 去掉 k = 0 模


def run(N, lam, m2_list, start, burn=500, sweeps=1500, seed=5, delta=1.2):
    rng = np.random.default_rng(seed)
    m2_0 = m2_list[0]
    if start == "brk":
        phi = np.full((N, N), np.sqrt(-m2_0 / lam)) + rng.normal(0.0, 0.3, (N, N))
    else:
        phi = np.zeros((N, N))
    ii, jj = np.meshgrid(np.arange(N), np.arange(N), indexing="ij")
    masks = [((ii + jj) % 2) == p for p in (0, 1)]
    out = []
    for m2 in m2_list:
        a1 = a2 = a4 = 0.0
        cnt = 0
        for sw in range(burn + sweeps):
            for mask in masks:
                nb = np.roll(phi, 1, 0) + np.roll(phi, -1, 0) + np.roll(phi, 1, 1) + np.roll(phi, -1, 1)
                prop = phi + (rng.random((N, N), dtype=np.float32) * 2.0 - 1.0) * delta
                dS = (2 + 0.5 * m2) * (prop * prop - phi * phi) - (prop - phi) * nb + 0.25 * lam * (prop ** 4 - phi ** 4)
                ok = mask & (rng.random((N, N), dtype=np.float32) < np.exp(-np.maximum(dS, 0.0)))
                phi = np.where(ok, prop, phi)
            if sw >= burn and sw % 5 == 0:
                a1 += phi.mean()
                a2 += (phi ** 2).mean()
                a4 += (phi ** 4).mean()
                cnt += 1
        a1 /= cnt
        a2 /= cnt
        a4 /= cnt
        out.append((m2, abs(a1), a2, 1 - a4 / (3 * a2 * a2)))
    return out


if __name__ == "__main__":
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 64
    lam = float(sys.argv[2]) if len(sys.argv) > 2 else 0.25
    I0 = massless_sum(N)
    print(f"N={N}  λ={lam}   无质量晶格和 I(0)={I0:.4f}   Hartree 失稳点 m²_s = -3λI(0) = {-3*lam*I0:.3f}")
    lo, hi = (-1.0, 0.3) if lam <= 0.3 else (-1.8, 0.2)
    cool = run(N, lam, list(np.round(np.arange(hi, lo - 1e-9, -0.1), 2)), "sym")
    heat = run(N, lam, list(np.round(np.arange(lo, hi + 1e-9, 0.1), 2)), "brk")
    print("   m²     降温 ⟨|φ|⟩ ⟨φ²⟩  U      升温 ⟨|φ|⟩ ⟨φ²⟩  U")
    for c, h in zip(cool, reversed(heat)):
        print(f"  {c[0]:+5.2f}    {c[1]:.3f}  {c[2]:.3f}  {c[3]:.3f}     {h[1]:.3f}  {h[2]:.3f}  {h[3]:.3f}")
