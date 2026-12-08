#!/usr/bin/env python3
"""Build a deduplicated, language-balanced KVARA JSONL dataset.
This organizes supplied examples; it does not invent or fact-check answers.
"""
from __future__ import annotations
import argparse, hashlib, json, re, sqlite3, sys, unicodedata
from collections import Counter
from pathlib import Path

LANGS = ("en", "ru", "ka")
LANG_NAMES = {"en": "English", "ru": "Russian", "ka": "Georgian"}
CATEGORIES = {"general_knowledge","reasoning","mathematics","science","programming",
"history_geography","language_translation","writing_communication","conversation",
"multilingual","critical_thinking","safety","creativity","tool_use"}

def norm(s):
    s = unicodedata.normalize("NFKC", s).casefold()
    return re.sub(r"\s+", " ", s).strip()

def infer_language(text):
    counts = Counter()
    for ch in text:
        cp = ord(ch)
        if 0x10A0 <= cp <= 0x10FF or 0x2D00 <= cp <= 0x2D2F: counts["ka"] += 1
        elif 0x0400 <= cp <= 0x052F: counts["ru"] += 1
        elif "a" <= ch.lower() <= "z": counts["en"] += 1
    if not counts: return None
    lang, n = counts.most_common(1)[0]
    return lang if n / sum(counts.values()) >= 0.55 else None

def digest_text(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()

def parse_record(raw, require_reviewed):
    for key in ("instruction", "input", "output"):
        if not isinstance(raw.get(key, ""), str): raise ValueError(f"{key} must be a string")
    instruction, user_input, output = (raw.get(k, "").strip() for k in ("instruction","input","output"))
    if not instruction or not output: raise ValueError("instruction and output must not be empty")
    if len(instruction)>12000 or len(user_input)>30000 or len(output)>50000: raise ValueError("record exceeds size limits")
    if len(output)<2: raise ValueError("output is too short")
    if require_reviewed and raw.get("reviewed") is not True: raise ValueError("record is not marked reviewed=true")
    lang = raw.get("language")
    aliases = {"en-US":"en","en-GB":"en","English":"en","ru-RU":"ru","Russian":"ru","ka-GE":"ka","Georgian":"ka"}
    lang = aliases.get(lang, lang)
    if lang not in LANGS: lang = infer_language(output)
    if lang not in LANGS: raise ValueError("language missing or could not be inferred")
    category = raw.get("category", "general_knowledge")
    if category not in CATEGORIES: category = "general_knowledge"
    digest = digest_text("\n".join((lang,norm(instruction),norm(user_input),norm(output))))
    payload = {"instruction":instruction,"input":user_input,"output":output,"language":lang,"category":category}
    for key in ("source","license","reviewed","reviewer_note"):
        if key in raw: payload[key] = raw[key]
    return lang, category, digest, digest_text(digest+":rank"), payload

def iter_jsonl(paths):
    for path in paths:
        with path.open(encoding="utf-8") as f:
            for line_no,line in enumerate(f,1):
                if not line.strip(): continue
                try: yield path,line_no,json.loads(line)
                except json.JSONDecodeError as exc: print(f"WARN {path}:{line_no}: invalid JSON: {exc}",file=sys.stderr)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input",required=True,help="JSONL file or directory containing JSONL shards")
    ap.add_argument("--output",default="kvara-75m-output")
    ap.add_argument("--target-per-language",type=int,default=25_000_000)
    ap.add_argument("--require-reviewed",action="store_true")
    ap.add_argument("--reset-index",action="store_true")
    args=ap.parse_args()
    if args.target_per_language<1: ap.error("--target-per-language must be positive")
    src=Path(args.input)
    files=[src] if src.is_file() else sorted(src.rglob("*.jsonl"))
    if not files: ap.error("no .jsonl input files found")
    out=Path(args.output); out.mkdir(parents=True,exist_ok=True)
    db_path=out/"kvara_index.sqlite3"
    if args.reset_index and db_path.exists(): db_path.unlink()
    db=sqlite3.connect(db_path)
    db.execute("PRAGMA journal_mode=WAL"); db.execute("PRAGMA synchronous=NORMAL"); db.execute("PRAGMA temp_store=FILE")
    db.execute("""CREATE TABLE IF NOT EXISTS examples (
      digest TEXT PRIMARY KEY, language TEXT NOT NULL, category TEXT NOT NULL,
      rank TEXT NOT NULL, payload TEXT NOT NULL)""")
    db.execute("CREATE INDEX IF NOT EXISTS idx_examples_lang_rank ON examples(language,rank)")
    stats=Counter(); batch=[]
    for path,line_no,raw in iter_jsonl(files):
        stats["read"]+=1
        if not isinstance(raw,dict): stats["rejected"]+=1; continue
        try: lang,category,digest,rank,payload=parse_record(raw,args.require_reviewed)
        except ValueError as exc:
            stats["rejected"]+=1
            if stats["rejected"]<=20: print(f"WARN {path}:{line_no}: {exc}",file=sys.stderr)
            continue
        batch.append((digest,lang,category,rank,json.dumps(payload,ensure_ascii=False)))
        if len(batch)>=5000:
            before=db.total_changes
            db.executemany("INSERT OR IGNORE INTO examples VALUES (?,?,?,?,?)",batch)
            added=db.total_changes-before; stats["unique_added"]+=added
            stats["duplicates"]+=len(batch)-added; db.commit(); batch.clear()
    if batch:
        before=db.total_changes
        db.executemany("INSERT OR IGNORE INTO examples VALUES (?,?,?,?,?)",batch)
        added=db.total_changes-before; stats["unique_added"]+=added
        stats["duplicates"]+=len(batch)-added; db.commit()
    counts={lang:db.execute("SELECT COUNT(*) FROM examples WHERE language=?",(lang,)).fetchone()[0] for lang in LANGS}
    split_counts={lang:Counter() for lang in LANGS}; selected=Counter()
    for lang in LANGS:
        rows=db.execute("SELECT rank,payload FROM examples WHERE language=? ORDER BY rank LIMIT ?",(lang,args.target_per_language))
        files_out={name:(out/f"{lang}.{name}.jsonl").open("w",encoding="utf-8") for name in ("train","validation","test")}
        total=min(counts[lang], args.target_per_language)
        train_end=max(1, min(int(total*0.90), total-2)) if total>=3 else total
        val_end=max(train_end+1, min(int(total*0.95), total-1)) if total>=3 else total
        try:
            for i,(rank,payload) in enumerate(rows):
                name="train" if i<train_end else ("validation" if i<val_end else "test")
                files_out[name].write(payload+"\\n")
                split_counts[lang][name]+=1; selected[lang]+=1
        finally:
            for f in files_out.values(): f.close()
    manifest={"project":"KVARA","dataset_target_total":args.target_per_language*3,
      "target_per_language":args.target_per_language,"languages":LANG_NAMES,
      "available_unique_examples":counts,"selected_examples":dict(selected),
      "splits":{k:dict(v) for k,v in split_counts.items()},"input_files":[str(p) for p in files],
      "review_policy":"requires reviewed=true" if args.require_reviewed else "human review still required before production training",
      "note":"This pipeline filters, deduplicates, balances and splits supplied data. It does not generate facts or verify correctness.",
      "ingestion_stats":dict(stats)}
    (out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    db.close(); print(json.dumps(manifest,ensure_ascii=False,indent=2))
    deficits={lang:max(0,args.target_per_language-counts[lang]) for lang in LANGS}
    if any(deficits.values()):
        print("\nINCOMPLETE: more unique source examples are needed.",file=sys.stderr)
        print(json.dumps({"missing_by_language":deficits},indent=2),file=sys.stderr)
        return 2
    print("\nCOMPLETE: all per-language quotas were met."); return 0

if __name__=="__main__": raise SystemExit(main())
