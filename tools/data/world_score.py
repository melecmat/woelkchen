import json,csv,numpy as np,datetime as dt,re,warnings; warnings.filterwarnings('ignore')
D='/tmp/g/'; P=json.load(open(D+'places.json')); M=dict(best_match='best',ecmwf_aifs025_single='aifs',ecmwf_ifs='ifs',icon_seamless='icon',gfs_seamless='gfs',ukmo_seamless='ukmo',meteofrance_seamless='mf',gem_seamless='gem',jma_seamless='jma',cma_grapes_global='cma'); L=(1,3,5)
S5=['aifs','ifs','icon','ukmo','gfs']; S7=S5+['mf','gem']; ALL=S7+['jma','cma']
ERR={}; RAIN={}
def arr(j,k): a=j['hourly'].get(k); return None if a is None else np.array([np.nan if x is None else x for x in a],float)
for c in P:
    jt,jp=(json.load(open(f'{D}fc_{c}_{v}.json')) for v in('temperature_2m','precipitation')); t=jt['hourly']['time']; n=len(t); t0=dt.datetime.fromisoformat(t[0]); y=np.full(n,np.nan); near=np.full(n,99.); wet=np.zeros(n//24); obs=np.zeros(n//24)
    for r in list(csv.reader(open(f'{D}ob_{c}.csv')))[1:]:
        if len(r)<4: continue
        q=(dt.datetime.fromisoformat(r[1])-t0).total_seconds()/3600; i=round(q)
        if 0<=i<n and abs(q-i)<near[i] and abs(q-i)<.35 and r[2]: y[i]=float(r[2]); near[i]=abs(q-i)
        # rain by local day is not needed: same UTC days for forecast and observation
        d=int(q//24)
        if 0<=d<n//24: obs[d]+=1; wet[d]+=bool(re.search(r'(?<!VC)(RA|DZ|SN)',r[3])) and 'VC' not in r[3]
    wet=np.where(obs>12,wet>=1,np.nan); ev=np.arange(n)>=31*24+120; E=ERR.setdefault(c,{}); R=RAIN.setdefault(c,{}); R['days']=np.nanmean(wet)
    for l in L:
        X={k:arr(jt,f'temperature_2m_previous_day{l}_{m}') for m,k in M.items()}; X={k:v for k,v in X.items() if v is not None and np.isfinite(v).mean()>.85}
        def put(k,f): E.setdefault(k,{})[l]=np.nanmean(np.abs(f-y)[ev])
        for k,v in X.items(): put(k,v)
        def mean(ms): ms=[m for m in ms if m in X]; return np.nanmean([X[m] for m in ms],0)
        put('mean5',mean(S5))
        def learn(ms):
            ms=[m for m in ms if m in X]; o=np.full(n,np.nan)
            for d in range(31+l,n//24):
                s=slice((d-l-30)*24,(d-l)*24); num=den=0
                for m in ms:
                    e=X[m][s]-y[s]; h=np.arange(len(e))%24//6; b=np.array([np.nanmean(e[h==k]) for k in range(4)]); w=1/max(.05,np.nanvar(e)); f=X[m][d*24:d*24+24]-b[np.arange(24)//6]
                    if np.isfinite(f).all() and np.isfinite(w): num=num+w*f; den+=w
                if den: o[d*24:d*24+24]=num/den
            return o
        put('mix7',learn(S7)); put('mix7+jma',learn(S7+['jma'])); put('mix7+cma',learn(S7+['cma'])); put('mix all9',learn(ALL))
        Y={k:arr(jp,f'precipitation_previous_day{l}_{m}') for m,k in M.items()}; Y={k:v for k,v in Y.items() if v is not None and np.isfinite(v).mean()>.85}; dd={k:np.nansum(v[:n//24*24].reshape(-1,24),1) for k,v in Y.items()}
        def pr(k,f): ok=np.isfinite(wet); w=f>=1; o=wet==1; h=(w&o&ok).sum(); fa=(w&~o&ok).sum(); mi=(~w&o&ok).sum(); cn=(~w&~o&ok).sum(); N=h+fa+mi+cn; e=((h+fa)*(h+mi)+(cn+fa)*(cn+mi))/N; R.setdefault(k,{})[l]=((h+cn-e)/(N-e),(h+cn)/N)
        for k,v in dd.items(): pr(k,v)
        md=lambda ms:np.median([dd[m] for m in ms if m in dd],0); pr('median7',md(S7)); pr('median9',md(ALL)); pr('median+jma',md(S7+['jma']))
G={'SE Asia':['bangkok','singapore','jakarta','manila','hanoi','kualalumpur'],'Latin America':['lima','cusco','bogota','saopaulo','buenosaires','mexicocity','santiago','quito'],'Tenerife':['tenerife'],'Tokyo':['tokyo']}
print('temperature: mean abs error, leads 1/3/5')
for g,cs in G.items():
    ks=sorted({k for c in cs for k in ERR[c]},key=lambda k:np.mean([np.mean(list(ERR[c].get(k,{1:np.nan}).values())) for c in cs])); print(f'\n{g}',[f"{c} {RAIN[c]['days']:.0%} wet" for c in cs])
    for k in ks: print(f"  {k:10s} {np.nanmean([np.mean(list(ERR[c][k].values())) for c in cs if k in ERR[c]]):.2f}   "+' '.join(f"{np.mean(list(ERR[c][k].values())):.2f}" if k in ERR[c] else '  – ' for c in cs))
    ks=[k for k in {k for c in cs for k in RAIN[c]} if k!='days']; sc=lambda k,i:np.nanmean([np.mean([v[i] for v in RAIN[c][k].values()]) for c in cs if k in RAIN[c]])
    print('  rain day yes/no: skill (0=chance), share right'); [print(f'    {k:10s} {sc(k,0):.2f} {sc(k,1):.0%}') for k in sorted(ks,key=lambda k:-sc(k,0))]
