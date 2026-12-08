# KVARA 75M dataset pipeline

Target: **25,000,000 English + 25,000,000 Russian + 25,000,000 Georgian = 75,000,000 unique examples**.

This repository contains the pipeline, not 75 million examples. The target is not yet achieved. The current starter dataset has only 30 examples.

## What the pipeline does

- Reads UTF-8 JSONL source shards.
- Requires instruction, input, and output.
- Uses an explicit language field (en, ru, ka) when available; otherwise it guesses from the assistant output's dominant script.
- Rejects malformed, empty, or oversized records.
- Deduplicates with SHA-256 using a disk-backed SQLite index.
- Selects up to the requested number of unique examples per language.
- Creates deterministic train/validation/test files (90/5/5).
- Writes a manifest with counts and missing quotas.

It does **not** invent examples, certify factual accuracy, or guarantee model quality. Every source must be legally usable, appropriately licensed, and quality-reviewed. Do not include private conversations, personal data, secrets, or copyrighted material without permission.

## Run in Google Colab

Put source JSONL shards in a folder named kvara_sources. Each line should look like:

~~~json
{"instruction":"Explain gravity simply.","input":"","output":"Gravity is the attraction between objects with mass.","language":"en","category":"science","source":"your-source-id","license":"CC-BY-4.0","reviewed":true}
~~~

Allowed language codes: en, ru, ka.

Then run:

~~~bash
!git clone --branch kvara-model-lab https://github.com/six239/KVARA-GLOBAL-GROUP.git
!python KVARA-GLOBAL-GROUP/ai-model/scripts/build_dataset.py --input kvara_sources --output kvara_75m --target-per-language 25000000 --require-reviewed
~~~

For a small smoke test against the current starter data:

~~~bash
!python KVARA-GLOBAL-GROUP/ai-model/scripts/build_dataset.py --input KVARA-GLOBAL-GROUP/ai-model/data/kvara_train.jsonl --output kvara_smoke_test --target-per-language 10
~~~

The smoke test will report incomplete quotas; that is expected. It verifies ingestion and output generation, not the 75M target.

## Output files

- en.train.jsonl, en.validation.jsonl, en.test.jsonl
- ru.train.jsonl, ru.validation.jsonl, ru.test.jsonl
- ka.train.jsonl, ka.validation.jsonl, ka.test.jsonl
- manifest.json
- kvara_index.sqlite3 (disk-backed deduplication index; keep it with the same dataset build)

Output rows preserve instruction, input, and output, and add language and category. The existing fine-tuning formatter can continue reading the three core fields.

## Scaling notes

75 million examples may require hundreds of gigabytes or more depending on average record length, plus temporary SQLite and output space. A free Colab T4 session and a phone are suitable for testing small samples, not reliably storing or training on the full corpus. Use persistent, authorized storage and distributed processing for the full target. Keep large datasets and model weights out of Git.

Do not train on validation or test splits. Rebuild the manifest after adding source shards. Inspect samples from every language and category, verify licensing and provenance, and run independent quality checks before training.
