#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""fit_hot_set.py -- the OUTSIDE least squares behind the named set `hotVLE` of
benzene-water and benzene-ethanol (NRTL, binary terms only; ethanol-water held
at the catalogue record).

usage: fit_hot_set.py <case-dir> <ethanol-benzene bubble extract> [--write]

Why outside the engine: the evidence that decides the set is a ternary
HETEROAZEOTROPE (one temperature and one vapour composition on the three-phase
line), and the engine's composite fit has no such row (FitComposite.cpp: T_bubble
of one pair, LLE, HE, ternaryLLE, tieLine).  Nothing computed here is trusted:
curation/engine_verify.py prints every number of the record from the engine.

Evidence (each value with its page):
  * Young, S., J. Chem. Soc., Trans. 81 (1902) 707-717, table on p. 710: the
    ternary mixture of constant boiling point, 64.85 C at 760 mm, 18.5 % alcohol,
    7.4 % water, 74.1 % benzene by weight (mole fractions 0.228 / 0.233 / 0.539;
    Young & Fortey, ibid. 739-752, tabulate the molecular percentages on p. 750;
    the text layer of the scan reads 22.8 / 28.3 / 53.9 there, which does not
    add to 100 -- the weights give 23.3 for water).  Fitted: T and the composition.
  * Jou & Mather, doi:10.1021/je034033g: benzene + water mutual solubility at
    333.15, 343.15, 353.15 K, read from the tracked file of
    data/curation/pairs/benzene-water (three of its ten tie lines).
  * Wang et al., doi:10.1016/j.fluid.2015.09.030: ethanol + benzene bubble
    temperatures at 101.33 kPa (19 points), the extract `choupo-thermoml
    extract-vle` fetches (gitignored: named on the command line).
Not fitted, compared by engine_verify.py: the benzene + water heteroazeotrope,
69.25 C and 8.83 % water by weight (Young 1902 p. 710, calculated from the
vapour pressures and "confirmed by actual experiments"; Young & Fortey p. 749
measured 69.31 C and 8.86 %).

Free: benzene-water a_ij, a_ji, alpha (b_ij, b_ji held at the set `binary`, the
slope of a 279-398 K solubility fit); ethanol-benzene b_ij, b_ji, alpha
(a = 0, the form of its set `binary`).  Eight penalty rows keep the organic end
of eight probe tie lines (feeds x_water 0.3, x_ethanol 0.04..0.32) away from a
spinodal at 328 K: the smallest eigenvalue of the Hessian of g_mix/RT there
stays above 0.04.  The three `binary` sets together hold a spurious
organic-organic split below about 338 K, and an unpenalised fit keeps it up to
332 K (15 third liquids at 330 K by the engine's test); the price of the
penalty is alpha of ethanol-benzene (0.48 unpenalised), paid in bubble AAD.

The vapour is an ideal gas and the saturation pressures are the catalogue
records' (Antoine for ethanol and benzene, the Wagner form for water), copied
below; engine_verify.py is what proves the copy agrees with the engine.
Needs numpy and scipy.
"""
import json, os, re, sys, warnings
import numpy as np
warnings.filterwarnings("ignore")
from scipy.optimize import fsolve, least_squares, brentq
P=1.01325
def psat(T):
    pb=10**(4.01814-1203.835/(T-53.226)); pe=10**(5.37229-1670.409/(T-40.191))
    Tc=647.096; t=1-T/Tc; c=(-7.85951783,1.84408259,-11.7866497,22.6807411,-15.9618719,1.80122502); e=(1,1.5,3,3.5,4,7.5)
    pw=220.64*np.exp(Tc/T*sum(ci*t**ei for ci,ei in zip(c,e)))
    return np.array([pe,pw,pb])
# params: dict (i,j)->(a,b), alpha (i,j) ; order e=0,w=1,b=2
EW=dict(t01=(-2.30868844,804.73962627),t10=(5.12458889,-1255.41078574),al=0.3)
#  the catalogue's sets `binary` (the start of the fit and the held b of benzene-water)
BW0=dict(t21=(-4.81337487,2998.99064462),t12=(1.73792402,1556.88047758),al=0.32352424)
EB0=dict(t02=(0.,158.84169614),t20=(0.,529.37627733),al=0.3)
def mats(T,BW=BW0,EB=EB0):
    tau=np.zeros((3,3)); al=np.zeros((3,3))
    f=lambda ab:ab[0]+ab[1]/T
    tau[0,1]=f(EW['t01']);tau[1,0]=f(EW['t10']);al[0,1]=al[1,0]=EW['al']
    tau[2,1]=f(BW['t21']);tau[1,2]=f(BW['t12']);al[2,1]=al[1,2]=BW['al']
    tau[0,2]=f(EB['t02']);tau[2,0]=f(EB['t20']);al[0,2]=al[2,0]=EB['al']
    return tau,np.exp(-al*tau)
def lng(x,T,BW=BW0,EB=EB0):
    tau,G=mats(T,BW,EB); x=np.asarray(x)
    S=G.T@x; Tt=(tau*G).T@x; c=Tt/S
    return c+ (G*(tau-c[None,:]))@(x/S)
def bub(x,T0=340,**k):
    f=lambda T:np.sum(x*np.exp(lng(x,T,**k))*psat(T))-P
    T=brentq(f,300,380); y=x*np.exp(lng(x,T,**k))*psat(T)/P
    return T,y
def homaz(x=np.array([.21,.21,.58]),**k):
    for i in range(400):
        T,y=bub(x,**k)
        if np.abs(y-x).max()<1e-9:break
        x=y
    return T,x
def full(v): return np.array([v[0],v[1],1-v[0]-v[1]])
def hetaz(g=None,**k):
    # unknowns T, x'(e,w), x''(e,w), s
    if g is None: g=[338,.41,.52,.2,.035,.15]
    def F(u):
        T=u[0]; xa=full(u[1:3]); xb=full(u[3:5]); s=u[5]
        if min(xa.min(),xb.min())<=1e-9: return np.ones(6)*1e3
        ga=np.exp(lng(xa,T,**k)); gb=np.exp(lng(xb,T,**k))
        y=xa*ga*psat(T)/P
        z=s*xa+(1-s)*xb
        return np.r_[np.log(xa*ga)-np.log(xb*gb), y.sum()-1, (y-z)[:2]]
    u,info,ier,msg=fsolve(F,g,full_output=True,xtol=1e-12)
    ok= ier==1 and np.abs(F(u)).max()<1e-8 and np.abs(full(u[1:3])-full(u[3:5])).max()>1e-3
    T=u[0]; xa=full(u[1:3]); xb=full(u[3:5]); s=u[5]
    return ok,T,s*xa+(1-s)*xb,xa,xb,s
def lle_bin(T,BW):   # benzene-water mutual solubility: returns x_b in water, x_w in benzene
    def F(u):
        xa=np.array([0,1-np.exp(u[0]),np.exp(u[0])]); xb=np.array([0,np.exp(u[1]),1-np.exp(u[1])])
        ga=lng(xa,T,BW=BW); gb=lng(xb,T,BW=BW)
        return [np.log(xa[1])+ga[1]-np.log(xb[1])-gb[1], np.log(xa[2])+ga[2]-np.log(xb[2])-gb[2]]
    u=fsolve(F,[np.log(6e-4),np.log(1e-2)]); return np.exp(u)
def binhet(BW):  # benzene-water heteroazeotrope
    def f(T):
        xbw,xwb=lle_bin(T,BW); xb=np.array([0,xwb,1-xwb]); return np.sum(xb*np.exp(lng(xb,T,BW=BW))*psat(T))-P
    T=brentq(f,335,348); xbw,xwb=lle_bin(T,BW); xb=np.array([0,xwb,1-xwb]); y=xb*np.exp(lng(xb,T,BW=BW))*psat(T)/P
    return T,y[2]
N=40
GRID=np.array([[i/N,j/N,1-(i+j)/N] for i in range(0,N+1) for j in range(0,N+1-i)],float)
GRID=np.clip(GRID,1e-4,None); GRID/=GRID.sum(1)[:,None]
def tpd(z,T,**k):
    mz=np.log(z)+lng(z,T,**k)
    best=(0,None)
    for w in GRID:
        d=np.sum(w*(np.log(w)+lng(w,T,**k)-mz))
        if d<best[0]-1e-9: best=(d,w)
    return best
def split(z,T,**k):
    z=np.asarray(z,float); d,w=tpd(z,T,**k)
    if w is None: return None
    # successive substitution LL flash from K=w/z-ish
    xa=w.copy(); xb=z+ (z-w)*0.2; xb=np.clip(xb,1e-6,None); xb/=xb.sum()
    for it in range(3000):
        K=np.exp(lng(xb,T,**k)-lng(xa,T,**k))   # xa/xb
        f=lambda s:np.sum(z*(K-1)/(1+s*(K-1)))
        lo,hi=1/(1-K.max())+1e-9, 1/(1-K.min())-1e-9
        try: s=brentq(f,max(lo,-5),min(hi,5))
        except Exception: return None
        nb=z/(1+s*(K-1)); na=K*nb; na/=na.sum(); nb/=nb.sum()
        if max(np.abs(na-xa).max(),np.abs(nb-xb).max())<1e-11: break
        xa,xb=na,nb
    if np.abs(xa-xb).max()<1e-3: return None
    return xa,xb,s,d
def het2(**k):
    for T0 in (337,334,330,339):
        for z in ([.228,.233,.539],[.3,.4,.3],[.25,.3,.45],[.15,.3,.55],[.1,.45,.45]):
            r0=split(z,T0,**k)
            if r0 is None: continue
            xa,xb=r0[0],r0[1]
            for s0 in (.2,.5,.8):
                r=hetaz([T0,xa[0],xa[1],xb[0],xb[1],s0],**k)
                if r[0] and -1e-6<=r[5]<=1+1e-6: return r
    return None
ZA=np.array([.228,.233,.539]); TA=338.00            # Young 1902 p. 710
SIG_T=0.1; SIG_Z=0.004; SIG_SOL=0.15; SIG_TB=0.2; TP=328.0; LAM0=0.04; SIG_LAM=0.02
ES=np.arange(0.04,0.33,0.04)
state={}
def unpack(p):
    return (dict(t21=(p[0],BW0['t21'][1]),t12=(p[1],BW0['t12'][1]),al=p[2]),
            dict(t02=(0.,p[3]),t20=(0.,p[4]),al=p[5]))
def ebres(EB):
    return np.array([bub(np.array([x,0,1-x]),EB=EB)[0]-T for x,T in EBD])
def solres(BW):
    r=[]
    for T,(a,b) in SOL.items():
        s=lle_bin(T,BW); r+=[np.log(s[0]/a)/SIG_SOL, np.log(s[1]/b)/SIG_SOL]
    return r
def res1(p):
    #  stage 1: the measured point itself -- split Young's composition at Young's
    #  temperature; the aqueous layer must boil at 1 atm with Young's vapour.
    BW,EB=unpack(p); r=solres(BW)
    sp=split(ZA,TA,BW=BW,EB=EB)
    x,pen=(ZA,5.0) if sp is None else (sp[0],0.0 if 0<sp[2]<1 else 5.0)
    y=x*np.exp(lng(x,TA,BW=BW,EB=EB))*psat(TA)/P
    return np.array(r+[(y.sum()-1)/0.0035,*((y/y.sum()-ZA)/SIG_Z),pen]+list(ebres(EB)/SIG_TB))
def lam(x,T,**k):
    #  smallest eigenvalue of the Hessian of g_mix/RT in (x_ethanol, x_water): > 0 inside the spinodal's outside
    def mu(u):
        xx=full(u); m=np.log(xx)+lng(xx,T,**k); return m[:2]-m[2]
    h=1e-5; u=np.array(x[:2]); H=np.zeros((2,2))
    for j in range(2):
        d=np.zeros(2); d[j]=h; H[:,j]=(mu(u+d)-mu(u-d))/(2*h)
    return np.linalg.eigvalsh((H+H.T)/2)[0]
def pen(BW,EB):
    #  the organic end of eight probe tie lines at TP must keep lam >= LAM0
    r=[]
    for e in ES:
        s=split(np.array([e,0.3,0.7-e]),TP,BW=BW,EB=EB)
        if s is None: r.append(0.0); continue
        o=s[0] if s[0][1]<s[1][1] else s[1]
        r.append(min(0.0,lam(o,TP,BW=BW,EB=EB)-LAM0)/SIG_LAM)
    return r
def res2(p):
    #  stage 2: the model's OWN heteroazeotrope against Young's, plus the penalty.
    BW,EB=unpack(p); r=solres(BW); h=None
    if 'g' in state:
        h=hetaz(state['g'],BW=BW,EB=EB)
        if not (h[0] and 0<h[5]<1): h=None
    if h is None: h=het2(BW=BW,EB=EB)
    if h is None: r+=[30,30,30,30]
    else:
        state['g']=[h[1],h[3][0],h[3][1],h[4][0],h[4][1],h[5]]
        r+=[(h[1]-TA)/SIG_T,*((h[2]-ZA)/SIG_Z)]
    return np.array(r+list(ebres(EB)/SIG_TB)+pen(BW,EB))
def table(path):
    body=open(path).read(); body=body[body.index('data'):]
    return np.array([[float(v) for v in ln.split()] for ln in body.splitlines() if re.match(r'\s*[0-9]',ln)])
if __name__=="__main__":
    case=os.path.abspath(sys.argv[1])
    EBD=table(sys.argv[2])[:,:2]
    sol=table(os.path.join(case,'..','benzene-water','constant','experiments','benzene-water-lle-je034033g.dat'))
    SOL={r[0]:(r[1],1-r[2]) for r in sol if r[0] in (333.15,343.15,353.15)}
    lb=np.array([-12,-6,0.15,-500,-500,0.2]); ub=np.array([2,8,0.47,2000,2000,0.6])
    p0=[BW0['t21'][0],BW0['t12'][0],0.32,158.8,529.4,0.3]
    o=least_squares(res1,p0,bounds=(lb,ub),diff_step=1e-4,max_nfev=150)
    o=least_squares(res2,o.x,bounds=(lb,ub),diff_step=1e-4,max_nfev=120)
    BW,EB=unpack(o.x); h=het2(BW=BW,EB=EB); e=ebres(EB); Tb,yb=binhet(BW)
    print("cost %.3f"%o.cost, "penalty rows",np.round(res2(o.x)[-len(ES):],2))
    print("benzene-water   a_ij %.8f  a_ji %.8f  alpha %.8f"%tuple(o.x[:3]))
    print("ethanol-benzene b_ij %.8f  b_ji %.8f  alpha %.8f"%tuple(o.x[3:]))
    print("heteroazeotrope (this script) %.2f K  %.3f/%.3f/%.3f; bubble AAD %.3f K max %.3f; benzene-water %.2f K y_benzene %.4f"%(h[1],*h[2],np.abs(e).mean(),np.abs(e).max(),Tb,yb))
    doc={"benzene-water":{"a_ij":round(o.x[0],8),"b_ij":BW0['t21'][1],"a_ji":round(o.x[1],8),"b_ji":BW0['t12'][1],"alpha":round(o.x[2],8)},
         "ethanol-benzene":{"a_ij":0.0,"b_ij":round(o.x[3],8),"a_ji":0.0,"b_ji":round(o.x[4],8),"alpha":round(o.x[5],8)},
         "azeotrope":{"T":round(h[1],4),"z":[round(v,6) for v in h[2]],"aqueous":[round(v,6) for v in max(h[3],h[4],key=lambda x:x[1])],
                      "organic":[round(v,6) for v in min(h[3],h[4],key=lambda x:x[1])],"note":"the outside solver's PROPOSAL; engine_verify.py judges it"}}
    if '--write' in sys.argv:
        json.dump(doc,open(os.path.join(case,'curation','hot_fit.json'),'w'),indent=1); print("wrote curation/hot_fit.json")
    else: print(json.dumps(doc))
