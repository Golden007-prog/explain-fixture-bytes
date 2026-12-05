---
name: explain-fixture-bytes
description: Diagnose a failing byte-sensitive fixture by comparing the original Git blob and the checked-out file, or two supplied files. Use for suspected CRLF, BOM, encoding or final-newline differences in parser tests and snapshots.
---

# Explain a fixture difference

1. Identify the repository root, tracked fixture path and baseline ref. Use the expected revision from the failure; otherwise label the baseline as HEAD. Resolve `scripts/explain.mjs` relative to the installed SKILL.md, regardless of the current project directory.
2. Run `node "SKILL_DIR/scripts/explain.mjs" tracked --repo "PROJECT" --path "relative/fixture" --ref HEAD --json`. When comparing supplied artifacts, use `compare --before FILE --after FILE --json` instead. Files stay local and are read as bytes.
3. Report the first differing zero-based offset, hex bytes or EOF, BOM, counts of CRLF/LF/CR, final-newline status and text relation. A tracked-file comparison also includes the source blob ID and effective current checkout attributes. These establish the observed difference; they do not establish its cause.
4. Inspect the test contract. When exact input bytes are essential, propose a targeted fixture or attribute adjustment and rerun the relevant test. When the test checks logical text, identify the appropriate text boundary to normalize. Keep byte-level findings separate from recommendations. Never rewrite a fixture just to make the diagnostic pass.
