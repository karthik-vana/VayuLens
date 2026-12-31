"""Paired circular date-block bootstrap for the frozen 2026 backtest."""
import json
import numpy as np
import pandas as pd
from ml.data import ROOT,load
from ml.train import dump

def main():
    expected=json.loads((ROOT/".cache/expected.json").read_text())
    all_rows,_=load()
    test=all_rows[all_rows.target.dt.year==2026].copy()
    pred=np.zeros(len(test),dtype=int)
    for city in expected:
        pred[test.city==city]=np.array(expected[city]["trend"])[:,0]
    test["gain"]=(test.aqi-test.y).abs()-(pred-test.y).abs()
    daily=test.groupby("target").gain.agg(["sum","count"])
    assert len(daily)==(daily.index.max()-daily.index.min()).days+1
    def estimate(span):
        rng=np.random.default_rng(281)
        n=len(daily)
        starts=rng.integers(n,size=(4000,int(np.ceil(n/span))))
        idx=(starts[:,:,None]+np.arange(span)).reshape(len(starts),-1)[:,:n]%n
        vals=daily["sum"].to_numpy()[idx].sum(axis=1)/daily["count"].to_numpy()[idx].sum(axis=1)
        return [round(float(v),4) for v in np.quantile(vals,[.025,.975])]
    report={"model":"trend","targetDays":len(daily),"meanGain":round(float(test.gain.mean()),4),
        "relativeGainPct":round(float(100*test.gain.mean()/(test.y-test.aqi).abs().mean()),3),
        "citiesImproved":int((test.groupby("city").gain.mean()>0).sum()),
        "blockBootstrap95":{str(b):estimate(b) for b in [7,14,28]}}
    print(report)
    dump(ROOT/"docs/uncertainty.json",report,True)
if __name__=="__main__":
    main()
