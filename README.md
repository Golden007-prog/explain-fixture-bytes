# Explain Fixture Bytes

When a parser test passes on one checkout and fails on another, compare the exact Git blob with the bytes the test read. The report names the first unequal byte, SHA-256 digests, BOMs, newline counts, final-newline differences and current Git attributes. It also checks whether the decoded text agrees after normalizing line endings.

## Install for your coding agents

With Git and Node.js 22.20 or later, install this skill for your user account across projects.

```sh
npx --yes skills@1.10.1 add Golden007-prog/explain-fixture-bytes --skill explain-fixture-bytes -g -a codex claude-code antigravity gemini-cli cursor --copy
```

Use `$explain-fixture-bytes` in Codex or `/explain-fixture-bytes` in Claude Code and Antigravity CLI. You can also describe the task in a new session. Omit `-g` for a project-only install. Local user installs apply to that machine. [Browse the ten skills and setup guide](https://golden007-prog.github.io/one-fact-flip/toolbox/skills/).

## Try it

Requires Node 22+. Comparing a tracked file also requires Git on PATH. From a freshly cloned repository:

```sh
git clone https://github.com/Golden007-prog/explain-fixture-bytes.git
cd explain-fixture-bytes
node skills/explain-fixture-bytes/examples/make-ending-pair.mjs example-output
node skills/explain-fixture-bytes/scripts/explain.mjs compare --before example-output/before.csv --after example-output/after.csv
node --test
```

The generator creates two small synthetic files in a new directory you name. Both contain the same two records. The second starts with a UTF-8 BOM and uses two CRLF endings. The first difference is at byte 0: `69` versus `ef`. The generator refuses to overwrite an existing directory.

## Check a real fixture

```sh
node skills/explain-fixture-bytes/scripts/explain.mjs tracked --repo /path/to/checkout --path test/fixtures/input.csv --ref HEAD --json
```

Use a root-relative Git path with forward slashes. The reference can be another commit or tag. The tool reads the selected Git tree with `ls-tree` and its stored blob with `cat-file`. It reads the current checkout directly and reports the current `text`, `eol` and `working-tree-encoding` attributes. A difference may come from intentional edits, conversion or a filter. Inspect the associated test before choosing a fix.

The limit is 8 MiB per file. UTF-8 and BOM-marked UTF-16 are decoded strictly. Binary, unsupported and invalid text still get byte offsets and digests. UTF-32 BOMs are identified, and UTF-32 newline counts are left uncharacterized. BOMs are reported separately from decoded text. The default exit status is 0 for a completed comparison, including a difference. Add `--check` for exit 1 on unequal bytes. Invalid input exits 2. The checker does not modify either file or the Git index.

## Evaluation prompts

- Generate the example pair. Is the first unequal byte the start of the first newline? Show the exact offset, hex bytes and independent evidence about line endings.
- Compare the bundled `receipt-lf.txt` and `receipt-edit.txt`. Does line-ending normalization account for the change? Describe the differing byte and what it represents.

## Prior work

A CloudWeGo parser issue records a verbatim-text test failing because Windows checked out its fixture with CRLF. Git’s attributes documentation explains the conversion rules. The git-renormalize skill diagnoses newline-driven working-tree churn. Explain Fixture Bytes focuses on one test artifact, both byte streams, the committed object ID and the first divergence. [Reported parser failure](https://github.com/cloudwego/eino/issues/1285) · [Git attributes](https://git-scm.com/docs/gitattributes) · [Related renormalization skill](https://skills.sh/nulfrog/skills/git-renormalize)

## Contribute

Add a small synthetic byte pair to the tests, preferably using explicit hexadecimal or escaped byte sequences so checkout conversion cannot change the expectation. Include the expected first offset, ending counts and text relation. Run `node --test` before opening a pull request.
