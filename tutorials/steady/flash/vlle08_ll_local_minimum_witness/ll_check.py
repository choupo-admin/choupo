# Independent check of the witness (numpy only): NRTL of the three pairs the case carries in
# constant/parameters/NRTL (ethanol-water: the 2026-12 sealed pair, a_ij -2.30868844, b_ij 804.73962627)
# (water/ethanol/benzene) at 298.15 K, G/RT of mixing minimised over k = 2 and k = 3
# liquid phases by random-start Nelder-Mead.  Run:  python3 ll_check.py
import numpy as np, sys
# order: water, ethanol, benzene
names=['water','ethanol','benzene']
def taus(T):
    a=np.zeros((3,3)); b=np.zeros((3,3)); al=np.zeros((3,3))
    def setp(i,j,aij,bij,aji,bji,alpha):
        a[i,j]=aij;b[i,j]=bij;a[j,i]=aji;b[j,i]=bji;al[i,j]=al[j,i]=alpha
    setp(1,0,-2.30868844,804.73962627,5.12458889,-1255.41078574,0.30)      # ethanol i, water j
    setp(2,0,-4.81337487,2998.99064462,1.73792402,1556.88047758,0.32352424)  # benzene i, water j
    setp(1,2,0,158.84169614,0,529.37627733,0.30)        # ethanol i, benzene j
    tau=a+b/T
    G=np.exp(-al*tau)
    np.fill_diagonal(G,1); np.fill_diagonal(tau,0)
    return tau,G
def lngamma(x,T):
    tau,G=taus(T)
    n=len(x)
    S=G.T@x            # S_j = sum_k x_k G_kj
    C=(tau*G).T@x      # sum_m x_m tau_mj G_mj
    lg=np.zeros(n)
    for i in range(n):
        t1=sum(x[j]*tau[j,i]*G[j,i] for j in range(n))/S[i]
        t2=sum(x[j]*G[i,j]/S[j]*(tau[i,j]-C[j]/S[j]) for j in range(n))
        lg[i]=t1+t2
    return lg
def gibbs(n,T):   # n moles vector, dimensionless G/RT mix
    n=np.maximum(n,1e-300); N=n.sum(); x=n/N
    return N*np.sum(x*(np.log(x)+lngamma(x,T)))

T = 298.15
z = np.array([.55, .05, .40])


def G3(v, k):
    s = np.exp(v.reshape(3, k)); s = s / s.sum(1, keepdims=True)
    return sum(gibbs(z * s[:, a], T) for a in range(k))


def nm(f, x0, it=2500):
    n = len(x0); S = [x0] + [x0 + 0.5 * np.eye(n)[i] for i in range(n)]; F = [f(s) for s in S]
    for _ in range(it):
        o = np.argsort(F); S = [S[i] for i in o]; F = [F[i] for i in o]
        c = np.mean(S[:-1], 0); r = c + (c - S[-1]); fr = f(r)
        if fr < F[0]:
            e = c + 2 * (c - S[-1]); fe = f(e)
            if fe < fr: S[-1], F[-1] = e, fe
            else: S[-1], F[-1] = r, fr
        elif fr < F[-2]: S[-1], F[-1] = r, fr
        else:
            k = c + 0.5 * (S[-1] - c); fk = f(k)
            if fk < F[-1]: S[-1], F[-1] = k, fk
            else:
                S = [S[0]] + [S[0] + 0.5 * (s - S[0]) for s in S[1:]]
                F = [F[0]] + [f(s) for s in S[1:]]
    i = int(np.argmin(F)); return S[i], F[i]


rng = np.random.default_rng(1)
for k in (2, 3):
    best = (1e9, None)
    for t in range(30):
        x, fv = nm(lambda v: G3(v, k), rng.normal(0, 2, 3 * k))
        if fv < best[0]: best = (fv, x)
    fv, x = best; s = np.exp(x.reshape(3, k)); s /= s.sum(1, keepdims=True)
    print(k, fv, [(z * s[:, a] / np.sum(z * s[:, a])).round(4).tolist() for a in range(k)],
          [np.sum(z * s[:, a]).round(4) for a in range(k)])
# --- tpd of the engine's published liquids (typed to six digits from the run), minimised on a grid
xa=np.array([0.927331,0.067440,0.005229]); xb=np.array([0.005453,0.024831,0.969716])
for nm_,xr in (('waterRich',xa),('organicRich',xb)):
    xr=xr/xr.sum(); h=np.log(xr)+lngamma(xr,T)
    best=(1e9,None); N=400
    for i in range(1,N):
        for j in range(1,N-i):
            y=np.array([i/N,j/N,1-(i+j)/N]); 
            d=float(np.sum(y*(np.log(y)+lngamma(y,T)-h)))
            if d<best[0]: best=(d,y)
    print('tpd grid min from',nm_,best[0],best[1])
print('activity diff', np.log(xa)+lngamma(xa/xa.sum(),T)-np.log(xb)-lngamma(xb/xb.sum(),T))
