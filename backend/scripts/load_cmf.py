"""Load the whole FHWA CMF Clearinghouse download, saved with its download date (#481). How and why:
data/reference/cmf.md.

    # a file already downloaded (give the day it was downloaded and, if known, FHWA's "Last Update" date):
    python backend/scripts/load_cmf.py --csv path/to/cmfclearinghouse.csv --downloaded 2026-11-10 --fhwa-updated 2026-09-15
    # download today's file from FHWA and load it (the raw CSV is kept next to the table):
    python backend/scripts/load_cmf.py --download --fhwa-updated 2026-09-15
    # list what is saved
    python backend/scripts/load_cmf.py --list
"""
import argparse
import datetime as dt
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from crashiq import cmf                                        # noqa: E402


def download(folder: Path, day: dt.date) -> Path:
    req = urllib.request.Request(cmf.SOURCE_URL, headers={"User-Agent": "CrashIQ/0.1 (+crash safety analysis)"})
    with urllib.request.urlopen(req, timeout=300) as r:
        data = r.read()
    out = folder / f"cmfclearinghouse_{day.isoformat()}.csv"
    folder.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv")
    ap.add_argument("--downloaded", type=dt.date.fromisoformat, help="day the file was downloaded (YYYY-MM-DD)")
    ap.add_argument("--download", action="store_true")
    ap.add_argument("--fhwa-updated", help='FHWA\'s "Last Update" date on the download page (YYYY-MM-DD)')
    ap.add_argument("--folder", type=Path, default=None)
    ap.add_argument("--replace", action="store_true", help="overwrite a different file saved for the same date")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    folder = a.folder or cmf.store_dir()
    if a.download:
        day = dt.date.today()
        path = download(folder, day)
    elif a.csv:
        if a.downloaded is None:
            ap.error("--csv needs --downloaded (the day the file was downloaded)")
        day, path = a.downloaded, Path(a.csv)
    elif not a.list:
        ap.error("give --csv, --download or --list")
    if a.download or a.csv:
        m = cmf.load_csv(path, day, folder=folder, fhwa_updated=a.fhwa_updated, replace=a.replace)
        state = "already saved, unchanged" if m["unchanged"] else "saved"
        print(f"{m['rows']} CMFs, {len(m['columns'])} columns, {m['blank_lines']} blank line(s) skipped; "
              f"SHA-256 {m['sha256']}; {state}: {m['path']}")
    for v in cmf.versions(folder):
        print(f"  {v['downloaded']}  FHWA update {v.get('fhwa_updated') or '?'}  {v['rows']} CMFs  {v['path'].name}")


if __name__ == "__main__":
    main()
