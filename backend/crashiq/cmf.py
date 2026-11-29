"""FHWA CMF Clearinghouse: the whole database, loaded as one dated table (#481).

User decision 2026-11-29 (docs/03 D9): use FHWA's full download, not a hand-picked list; load all of it, saved with its
download date; no filtering at load. The star floor (3 stars and up) and the site-fit rules are a later, separate step.

- Source: https://cmfclearinghouse.fhwa.dot.gov/cmf_data.php, the CSV link (SOURCE_URL). FHWA offers it "for users who
  would like to use automated routines to regularly ingest data"; refreshed a few times a year (the page shows "Last
  Update"). Field meanings: FHWA's data dictionary PDF on the same page.
- Store: data/cache/cmf/cmf_clearinghouse_<download date>.sqlite (never committed), one file per download. Table `cmf`
  has the file's columns in the file's order, every value the exact text FHWA wrote (FHWA's null marker `\\N` and empty
  cells are left as they are; reading them is the filter step's job). Table `meta` holds the download date, FHWA's
  "Last Update" date when given, the source, the file's SHA-256, row and column counts.
- Nothing is dropped quietly: a row with the wrong number of cells, a repeated or missing CMF ID (`crfid`) or a file
  with no `crfid` column stops the load and nothing is saved. Only fully blank lines (the file ends with one) are
  skipped, and counted.
- Loading the same file for the same date again changes nothing; a different file for a date already saved is refused
  unless `replace=True`. How to load or refresh: data/reference/cmf.md, backend/scripts/load_cmf.py.
"""

from __future__ import annotations

import csv
import datetime as dt
import hashlib
import io
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path

SOURCE_URL = "https://cmfclearinghouse.fhwa.dot.gov/cmf_datacsv.php?file=cmfclearinghouse.csv"
PAGE_URL = "https://cmfclearinghouse.fhwa.dot.gov/cmf_data.php"
SCHEMA = 1
ID = "crfid"
PREFIX = "cmf_clearinghouse_"


def store_dir() -> Path:
    from .settings import ROOT
    return ROOT / "data" / "cache" / "cmf"


def path_for(downloaded: dt.date, folder: Path | None = None) -> Path:
    return Path(folder or store_dir()) / f"{PREFIX}{downloaded.isoformat()}.sqlite"


def _parse(data: bytes) -> tuple[list[str], list[list[str]], int]:
    text = data.decode("utf-8-sig")
    reader = csv.reader(io.StringIO(text, newline=""))
    try:
        header = next(reader)
    except StopIteration:
        raise ValueError("the file is empty") from None
    if ID not in header:
        raise ValueError(f"no {ID} column: not a CMF Clearinghouse file")
    if len(set(header)) != len(header):
        raise ValueError("repeated column names in the header")
    rows, blank, seen = [], 0, set()
    for row in reader:
        if not any(c.strip() for c in row):
            blank += 1
            continue
        if len(row) != len(header):
            raise ValueError(f"line {reader.line_num}: {len(row)} cells, the header has {len(header)}")
        cid = row[header.index(ID)].strip()
        if not cid or cid in seen:
            raise ValueError(f"line {reader.line_num}: {'missing' if not cid else 'repeated'} {ID} {cid!r}")
        seen.add(cid)
        rows.append(row)
    return header, rows, blank


def load_csv(csv_path: Path | str, downloaded: dt.date, folder: Path | None = None, source: str = SOURCE_URL,
             fhwa_updated: str | None = None, replace: bool = False) -> dict:
    """Load the whole file into data/cache/cmf/cmf_clearinghouse_<downloaded>.sqlite; returns its meta plus `path`
    and `unchanged` (True when that exact file was already saved for that date)."""
    data = Path(csv_path).read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    target = path_for(downloaded, folder)
    if target.exists():
        was = read_meta(target)
        if was.get("sha256") == sha:
            return {**was, "path": target, "unchanged": True}
        if not replace:
            raise FileExistsError(f"{target.name} already holds a different file (SHA-256 {was.get('sha256')}); "
                                  "pass replace=True to overwrite it")
    header, rows, blank = _parse(data)
    meta = {"schema": SCHEMA, "downloaded": downloaded.isoformat(), "fhwa_updated": fhwa_updated, "source": source,
            "sha256": sha, "bytes": len(data), "rows": len(rows), "blank_lines": blank, "columns": header,
            "loaded_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    cols = ", ".join(f'"{c}" TEXT' for c in header)
    with closing(sqlite3.connect(tmp)) as con:
        con.execute(f"CREATE TABLE cmf ({cols})")
        con.executemany(f"INSERT INTO cmf VALUES ({', '.join('?' * len(header))})", rows)
        con.execute(f'CREATE UNIQUE INDEX cmf_id ON cmf ("{ID}")')
        con.execute("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)")
        con.executemany("INSERT INTO meta VALUES (?, ?)", [(k, json.dumps(v)) for k, v in meta.items()])
        con.commit()
    os.replace(tmp, target)
    return {**meta, "path": target, "unchanged": False}


def read_meta(path: Path | str) -> dict:
    with closing(sqlite3.connect(f"file:{Path(path).as_posix()}?mode=ro", uri=True)) as con:
        return {k: json.loads(v) for k, v in con.execute("SELECT key, value FROM meta")}


def versions(folder: Path | None = None) -> list[dict]:
    """Every saved download, oldest first."""
    d = Path(folder or store_dir())
    out = [{**read_meta(p), "path": p} for p in d.glob(f"{PREFIX}*.sqlite")] if d.is_dir() else []
    return sorted(out, key=lambda m: m["downloaded"])


def latest(folder: Path | None = None) -> Path | None:
    v = versions(folder)
    return v[-1]["path"] if v else None
