# CMF Clearinghouse store (#481)

**What:** FHWA's Crash Modification Factors Clearinghouse, the whole database as FHWA publishes it for tools to load.
A CMF (crash modification factor) is a multiplier for how a countermeasure changes crashes: 0.80 means 20% fewer.
User decision 2026-11-29 (docs/03 D9): load the full download, saved with its download date, with **no filtering at
load**. The 3-star floor and the site-fit rules (D9) are applied later, as a separate step.

**Where:** `data/cache/cmf/cmf_clearinghouse_<download date>.sqlite`, one file per download, never committed.
- Table `cmf`: one row per CMF, keyed by FHWA's CMF ID `crfid`; all 183 columns in FHWA's order, every value the exact
  text in the file. FHWA writes `\N` for "no value" in some cells; it is kept as is and read by the filter step.
  Field meanings: FHWA's data dictionary (link below).
- Table `meta`: download date, FHWA's "Last Update" date when given, source URL, SHA-256 of the file (a fingerprint
  that proves which exact file was loaded), byte size, row count, blank lines skipped, the column list, load time.
- The loader stops, saving nothing, on a row with the wrong number of cells, a missing or repeated `crfid`, or a file
  with no `crfid` column. Only fully blank lines are skipped (the file ends with one), and they are counted.

**Load or refresh** (FHWA updates the file a few times a year; the page shows "Last Update"):

```
python backend/scripts/load_cmf.py --download --fhwa-updated <Last Update date>
python backend/scripts/load_cmf.py --csv path/cmfclearinghouse.csv --downloaded 2026-11-10
python backend/scripts/load_cmf.py --list
```

- Download page: https://cmfclearinghouse.fhwa.dot.gov/cmf_data.php (CSV, XLSX, XML and the data dictionary PDF).
- Loading the same file for the same date again changes nothing; a different file for a date already saved is refused
  unless `--replace`. A new download gets its own dated file, so earlier studies can name the version they used.

**Loaded so far:** 2026-11-10 download: 10,178 CMFs, 183 columns, 1 blank line skipped, SHA-256
`e9229433bbcb06340ea4cc3693a1d3474be24a7054a5139f334c3dab644a8cd7`. Star ratings: 5★ 612, 4★ 2,539, 3★ 3,299, 2★
1,739, 1★ 746, unrated 1,243 (-2: 983, -3: 148, -4: 112). FHWA's "Last Update" for this file wasn't noted when it was
downloaded. On 2026-11-29 the page showed 2026-09-15.

**Terms for a paid product (checked 2026-11-29, not legal advice):**
- The download page invites tools to load the data ("automated routines to regularly ingest data … into analytical
  tools"). No licence or terms-of-use page was found on the Clearinghouse site.
- Every page carries this notice: the information is "disseminated under the sponsorship of the U.S. Department of
  Transportation in the interest of information exchange"; the U.S. Government "assumes no liability" for its use; it
  "does not constitute a standard, specification, or regulation, nor is it a substitute for sound engineering
  judgment." The FAQ adds that inclusion is not an endorsement of a CMF.
- The site is funded by FHWA and run by the University of North Carolina Highway Safety Research Center. Work by U.S.
  government employees has no copyright (17 U.S.C. 105). Work by a contractor or university may have copyright, and
  the site doesn't say which applies here.
- CMF values, ratings and study conditions are facts. The text fields are different: `abstract` (filled on 9,418
  rows), `title` and `citation` describe published papers whose publishers may hold copyright, and countermeasure
  pictures (`cmImageFile`) are not in the download.
- Before it ships: show CMF facts and a citation with a link to FHWA's CMF page (detail.php?facid=<crfid>), not the
  paper abstracts; carry FHWA's no-liability / engineering-judgment notice; and, if the user agrees, ask the FHWA
  contact named on the site to confirm reuse in a paid product.
