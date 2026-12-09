#!/usr/bin/env python3
"""Generate compact JSON HL7 v2 definitions for the web viewer.

Sources (see THIRD_PARTY.md):
  * hl7apy (MIT)          – message structures, groups, segments, fields, datatypes, table codes
  * HL7 Terminology (CC0) – table names and code descriptions

Usage:
  python generate.py --versions 2.5.1 --out ../../packages/hl7v2-defs/data

The output is deterministic (sorted keys, no timestamps) so CI can verify that the
committed JSON matches the generator.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import importlib
import importlib.metadata
import io
import json
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

THO_VERSION = "7.5.0"
THO_URL = f"https://packages.fhir.org/hl7.terminology/{THO_VERSION}"
THO_SHA256 = "c54ebe534cd3f2474459eaed68e54c34f09b003766605b19e5552db376f2cc42"
CACHE_DIR = Path(__file__).parent / ".cache"

# Words that stay lower case in generated titles (except at the start).
SMALL_WORDS = {"of", "or", "and", "the", "for", "to", "by", "in", "on", "at", "a", "an", "from", "with", "per"}
# Abbreviations that stay upper case.
UPPER_WORDS = {"ID", "HL7", "MSH", "PID", "EI", "CE", "CWE", "CNE", "XCN", "XPN", "XAD", "NPI", "UPIN", "ISO", "URL",
               "SSN", "DEA", "LOINC", "PV1", "ABS", "QRY", "DRG", "UB", "UB82", "UB92", "ICD", "CPT", "OID", "MSA",
               "ERR", "NTE", "OBX", "OBR", "ORC", "DOB", "UCUM", "II", "MDF", "MFE", "MFN", "QBP", "RSP"}


def title_case(snake: str) -> str:
    words = snake.split("_")
    out = []
    for i, w in enumerate(words):
        if w == "S" and out:  # MOTHER_S_MAIDEN_NAME -> Mother's Maiden Name
            out[-1] += "'s"
        elif w in UPPER_WORDS:
            out.append(w)
        elif i > 0 and w.lower() in SMALL_WORDS:
            out.append(w.lower())
        else:
            out.append(w.capitalize())
    return " ".join(out)


def table_id(name: str | None) -> str | None:
    if not name:
        return None
    m = re.fullmatch(r"HL7(\d{4})", name)
    return m.group(1) if m else name


def load_tho() -> dict[str, dict]:
    """Return {table_number: {"name": str, "codes": {code: display}}} from the THO package."""
    CACHE_DIR.mkdir(exist_ok=True)
    tgz = CACHE_DIR / f"hl7.terminology-{THO_VERSION}.tgz"
    if not tgz.exists():
        print(f"Downloading {THO_URL}", file=sys.stderr)
        with urllib.request.urlopen(THO_URL) as resp:  # noqa: S310 - fixed https URL
            tgz.write_bytes(resp.read())
    data = tgz.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != THO_SHA256:
        raise SystemExit(f"THO package checksum mismatch: {digest}")

    tables: dict[str, dict] = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        for member in tar.getmembers():
            m = re.fullmatch(r"package/CodeSystem-v2-(\d{4})\.json", member.name)
            if not m:
                continue
            cs = json.load(tar.extractfile(member))
            codes = {}
            for concept in cs.get("concept", []):
                display = concept.get("display") or concept.get("definition")
                if display:
                    codes[concept["code"]] = display.strip()
            purpose = cs.get("purpose", "")
            pm = re.search(r"V2 table \d{4} \((.*)\)\s*$", purpose)
            name = pm.group(1) if pm else (cs.get("title") or cs.get("name") or "")
            tables[m.group(1)] = {"name": name, "codes": codes}
    return tables


def gen_version(version: str, tho: dict[str, dict]) -> dict:
    mod = importlib.import_module("hl7apy.v" + version.replace(".", "_"))
    DATATYPES, DATATYPES_STRUCTS = mod.DATATYPES, mod.DATATYPES_STRUCTS
    FIELDS, SEGMENTS, GROUPS, MESSAGES, TABLES = mod.FIELDS, mod.SEGMENTS, mod.GROUPS, mod.MESSAGES, mod.TABLES

    used_tables: set[str] = set()

    def note_table(t):
        tid = table_id(t)
        if tid:
            used_tables.add(tid)
        return tid

    # Datatypes: composite -> list of components; primitive types are listed with no components.
    datatypes: dict[str, dict] = {}
    for dt_name, comps in sorted(DATATYPES_STRUCTS.items()):
        components = []
        for comp_name, ref, _card, _kind in comps:
            _type, _struct, comp_dt, comp_title, comp_table, _len = DATATYPES[comp_name]
            c = {"name": title_case(comp_title), "dt": comp_dt or "varies"}
            tid = note_table(comp_table)
            if tid:
                c["table"] = tid
            components.append(c)
        datatypes[dt_name] = {"components": components}
    primitives = set()
    for _type, _struct, dt, *_ in DATATYPES.values():
        if dt and dt not in DATATYPES_STRUCTS:
            primitives.add(dt)
    for f in FIELDS.values():
        if f[2] and f[2] not in DATATYPES_STRUCTS:
            primitives.add(f[2])
    for p in sorted(primitives):
        datatypes.setdefault(p, {"primitive": True})

    # Segments
    segments: dict[str, dict] = {}
    for seg_name, (_kind, children) in sorted(SEGMENTS.items()):
        fields = []
        for field_name, ref, (mn, mx), _k in children:
            if ref is None:  # unknown/withdrawn placeholder
                fields.append({"name": "", "dt": "varies", "min": mn, "max": mx})
                continue
            _t, _struct, dt, title, table, _len = ref
            # dt is None for OBX-5 (type given by OBX-2) and withdrawn fields
            f = {"name": title_case(title), "dt": dt or "varies", "min": mn, "max": mx}
            tid = note_table(table)
            if tid:
                f["table"] = tid
            fields.append(f)
        segments[seg_name] = {"fields": fields}

    def structure(children):
        out = []
        for name, ref, (mn, mx), kind in children:
            if kind == "SEG":
                out.append({"seg": name, "min": mn, "max": mx})
            else:
                out.append({"group": name, "min": mn, "max": mx})
        return out

    groups = {}
    for g_name, (g_kind, children) in sorted(GROUPS.items()):
        groups[g_name] = {"kind": g_kind, "children": structure(children)}
    messages = {}
    for m_name, (m_kind, children) in sorted(MESSAGES.items()):
        messages[m_name] = {"kind": m_kind, "children": structure(children)}

    # Tables: codes from hl7apy (version specific), descriptions from THO.
    tables: dict[str, dict] = {}
    all_ids = {table_id(t) for t in TABLES} | used_tables
    for tid in sorted(t for t in all_ids if t):
        apy = TABLES.get("HL7" + tid)
        tho_t = tho.get(tid, {"name": "", "codes": {}})
        name = tho_t["name"] or (apy[0] if apy else "")
        codes = list(apy[1]) if apy else []
        values = {code: tho_t["codes"].get(code, "") for code in codes}
        tables[tid] = {"name": name, "values": values}

    return {
        "version": version,
        "sources": {"hl7apy": importlib.metadata.version("hl7apy"),
                    "hl7.terminology": THO_VERSION},
        "datatypes": datatypes,
        "segments": segments,
        "groups": groups,
        "messages": messages,
        "tables": tables,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--versions", nargs="+", default=["2.5.1"])
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()

    tho = load_tho()
    args.out.mkdir(parents=True, exist_ok=True)
    for v in args.versions:
        data = gen_version(v, tho)
        text = json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n"
        path = args.out / f"v{v}.json"
        path.write_text(text, encoding="utf-8")
        gz = len(gzip.compress(text.encode("utf-8"), 9))
        print(f"{path.name}: {len(text) / 1024:.0f} kB raw, {gz / 1024:.0f} kB gzip, "
              f"{len(data['segments'])} segments, {len(data['messages'])} message structures, "
              f"{len(data['tables'])} tables", file=sys.stderr)


if __name__ == "__main__":
    main()
