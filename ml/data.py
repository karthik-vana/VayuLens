"""Fetch pinned, verifiable public snapshots. Never fill missing bulletin days."""
from pathlib import Path
import hashlib
import urllib.request
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
CITIES = sorted(["Visakhapatnam", "Delhi", "Chennai", "Mumbai", "Pune", "Bengaluru",
                 "Hyderabad", "Vijayawada", "Tirupati", "Rajamahendravaram", "Amaravati",
                 "Ahmedabad", "Kolkata", "Lucknow", "Kanpur", "Jaipur", "Nagpur", "Noida",
                 "Gurugram", "Thiruvananthapuram", "Patna", "Indore", "Guwahati", "Chandigarh"])
SOURCES = {
    "aqi_clean.csv.gz": (
        "koushikxy/india-city-air-quality-python/7f30cf5064e30b3b8b85eb196d7b40028d6783bc/data/aqi_clean.csv.gz",
        "ab2d3fbe1c801833fca42a187ec90494873cece26a542d93390e632c099568b7"),
    "second.csv": (
        "urbanemissionsinfo/AQI_bulletins/7795b59c3db79045fe36e52494a95c52713863a3/data/Processed/AllIndiaBulletins_2026.csv",
        "d35db43f195e413442e4041cbf33261cd0a9ebe2cec0a97f1e4b5ef1e0c1fca6"),
}

def source(name):
    rel, expected = SOURCES[name]
    path = ROOT / ".cache" / name
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        with urllib.request.urlopen("https://raw.githubusercontent.com/" + rel, timeout=90) as response:
            raw = response.read(8_000_000)
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError("Unexpected download for " + name)
        path.write_bytes(raw)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError("Checksum mismatch for " + name)
    return path

def pairs(frame):
    d = frame.sort_values(["city", "date"]).copy()
    d["target"] = d["date"] + pd.Timedelta(days=1)
    truth = d[["city","date","aqi"]].rename(columns={"date":"target","aqi":"y"})
    return d.merge(truth, on=["city","target"], validate="one_to_one").sort_values(["target","city"]).reset_index(drop=True)

def load():
    d = pd.read_csv(source("aqi_clean.csv.gz"), usecols=["city","date","aqi"],parse_dates=["date"])
    v = pd.read_csv(source("second.csv"),parse_dates=["date"]).rename(columns={"City":"city","Index Value":"check"})
    if d.isna().any().any() or not d.aqi.between(1,500).all() or not (d.aqi % 1 == 0).all():
        raise ValueError("Invalid reading")
    both = d.merge(v, on=["date","city"],validate="one_to_one")
    if len(both) != 68988 or (both.aqi != both.check).any():
        raise ValueError("Independent extraction disagreement")
    sample = d[d.city.isin(CITIES)].copy()
    rows = pairs(sample)
    audit = dict(sourceRows=len(d), sourceCities=d.city.nunique(), crossChecked=len(both),
                 selectedChecks=int(both.city.isin(CITIES).sum()), selectedRows=len(sample),
                 noNextDay=len(sample)-len(rows), pairs=len(rows))
    return rows, audit

if __name__ == "__main__":
    print(load()[1])
