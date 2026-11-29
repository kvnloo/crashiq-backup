"""#481: the whole FHWA CMF Clearinghouse download, loaded as is and saved with its download date (user decision
2026-11-29, docs/03 D9). No filtering at load: every row in the file is in the table, whatever its star rating or
study conditions."""

from __future__ import annotations

import datetime as dt
import sqlite3
from contextlib import closing

import pytest

from crashiq import cmf
from conftest import FIXTURES

SMALL = FIXTURES / "cmf" / "cmf_small.csv"
DAY = dt.date(2026, 11, 10)


def rows(path):
    with closing(sqlite3.connect(path)) as con:
        con.row_factory = sqlite3.Row
        return [dict(r) for r in con.execute("SELECT * FROM cmf ORDER BY rowid")]


def test_every_row_loaded_with_no_filter(tmp_path):
    meta = cmf.load_csv(SMALL, DAY, folder=tmp_path)
    got = rows(meta["path"])
    assert [r["crfid"] for r in got] == ["1", "2", "3"]
    # a 1-star and an unrated (-3) CMF are kept: the star floor and site-fit rules are a later, separate step
    assert [r["qualRating"] for r in got] == ["3", "1", "-3"]
    assert meta["rows"] == 3


def test_values_kept_exactly_as_fhwa_wrote_them(tmp_path):
    got = rows(cmf.load_csv(SMALL, DAY, folder=tmp_path)["path"])
    assert got[0]["cmName"] == "Made-up lane change, test only"
    assert got[0]["abstract"].splitlines() == ["Line one", "line two"]   # a quoted line break stays in its cell
    assert got[1]["adjStanErrorAmf"] == "\\N"                     # FHWA's null marker, not reinterpreted at load
    assert got[2]["adjStanErrorAmf"] == ""
    assert got[2]["crashType"] == "Rear end, Angle"
    assert list(got[0])[:8] == ["crfid", "cmid", "cmName", "qualRating", "accModFactor", "adjStanErrorAmf",
                                "crashType", "abstract"]


def test_saved_with_download_date_and_file_fingerprint(tmp_path):
    meta = cmf.load_csv(SMALL, DAY, folder=tmp_path, fhwa_updated="2026-09-15")
    assert meta["path"] == tmp_path / "cmf_clearinghouse_2026-11-10.sqlite"
    stored = cmf.read_meta(meta["path"])
    assert stored["downloaded"] == "2026-11-10"
    assert stored["fhwa_updated"] == "2026-09-15"
    assert stored["rows"] == 3
    assert stored["blank_lines"] == 1
    assert stored["source"] == cmf.SOURCE_URL
    assert len(stored["sha256"]) == 64
    assert stored["columns"][0] == "crfid" and len(stored["columns"]) == 8


def test_same_file_same_date_is_a_no_op_and_a_different_file_is_refused(tmp_path):
    first = cmf.load_csv(SMALL, DAY, folder=tmp_path)
    again = cmf.load_csv(SMALL, DAY, folder=tmp_path)
    assert again["sha256"] == first["sha256"] and again["unchanged"] is True
    other = tmp_path / "other.csv"
    other.write_bytes(SMALL.read_bytes().replace(b"1.21", b"1.22"))
    with pytest.raises(FileExistsError):
        cmf.load_csv(other, DAY, folder=tmp_path)
    assert rows(first["path"])[0]["accModFactor"] == "1.21"       # the saved version is untouched
    replaced = cmf.load_csv(other, DAY, folder=tmp_path, replace=True)
    assert rows(replaced["path"])[0]["accModFactor"] == "1.22"


def test_a_short_row_stops_the_load_instead_of_losing_it(tmp_path):
    bad = tmp_path / "bad.csv"
    bad.write_bytes(SMALL.read_bytes().replace(b"2,46,Made-up sign test,1,0.9,\\N,Angle,", b"2,46,cut short"))
    with pytest.raises(ValueError, match="line"):
        cmf.load_csv(bad, DAY, folder=tmp_path / "out")
    assert not (tmp_path / "out" / "cmf_clearinghouse_2026-11-10.sqlite").exists()


def test_a_repeated_cmf_id_stops_the_load(tmp_path):
    bad = tmp_path / "dup.csv"
    bad.write_bytes(SMALL.read_bytes().replace(b"\r\n3,47,", b"\r\n2,47,"))
    with pytest.raises(ValueError, match="crfid"):
        cmf.load_csv(bad, DAY, folder=tmp_path / "out")


def test_a_file_without_crfid_is_refused(tmp_path):
    bad = tmp_path / "nohead.csv"
    bad.write_bytes(SMALL.read_bytes().replace(b"crfid,", b"id,", 1))
    with pytest.raises(ValueError, match="crfid"):
        cmf.load_csv(bad, DAY, folder=tmp_path)


def test_versions_listed_oldest_first_and_latest_picked(tmp_path):
    assert cmf.versions(tmp_path) == [] and cmf.latest(tmp_path) is None
    cmf.load_csv(SMALL, dt.date(2026, 11, 10), folder=tmp_path)
    cmf.load_csv(SMALL, dt.date(2025, 11, 3), folder=tmp_path)
    assert [v["downloaded"] for v in cmf.versions(tmp_path)] == ["2025-11-03", "2026-11-10"]
    assert cmf.latest(tmp_path) == tmp_path / "cmf_clearinghouse_2026-11-10.sqlite"


def test_byte_order_mark_is_not_part_of_the_first_column(tmp_path):
    bom = tmp_path / "bom.csv"
    bom.write_bytes(b"\xef\xbb\xbf" + SMALL.read_bytes())
    meta = cmf.load_csv(bom, DAY, folder=tmp_path / "out")
    assert cmf.read_meta(meta["path"])["columns"][0] == "crfid"
