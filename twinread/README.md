# TwinRead 双读

**Can an encoding error make a product catalog look cleaner?** Yes. This 21-byte CSV gets through two strict decoders. Pick the wrong one and the only collision disappears.

| How the same bytes are read | Product keys | Quantities | Outcome | Rule to look up in Knolo |
| --- | --- | --- | --- | --- |
| Automatic, no BOM or declared encoding | withheld | withheld | HOLD | [dualvalid](rules/dualvalid.md) |
| Exporter confirms UTF-8 | é, É | 3, 5 | REVIEW | [foldcollision](rules/foldcollision.md) |
| Suppose we select GB18030 instead | 茅, 脡 | 3, 5 | PASS on that reading | [clearcheck](rules/clearcheck.md) |

The first difference starts at byte offset 9, counting from zero. The two bytes `c3 a9` can mean either `é` or `茅`. The two bytes `c3 89` can mean either `É` or `脡`. Uppercase makes the first pair collide under the test catalog's comparison rule. Both readings preserve every quantity. Choosing a decoder by counting warnings would select the clean-looking result even for a UTF-8 export.

## Try it offline

Save [TwinRead.html](TwinRead.html) locally and open it in a modern browser. It includes the engine and both synthetic examples. No install or login is needed. Select **21 字节反例**, compare the previews and switch between UTF-8 and GB18030. Return to **商品表示例** and select UTF-8 to see repeated identifiers, full-width digits and missing values. **仅看风险** filters to affected rows. **导出 JSON 报告** saves the local review report. It contains headers, record numbers and findings, so check it before sharing.

中文操作界面。打开单文件即可试用，选“21 字节反例”可以复现实验。处理自己的表时，请先确认导出编码，再指定商品编码列。工具只在本机检查，不上传、不去重、不写回。表头是第 1 条逻辑记录。带换行的引号字段仍算一条记录。

## Reproduce on the command line

Run in this directory. Node 24 with full ICU was used on Windows. The first three checks have no npm dependencies.

```sh
node scripts/cases.mjs
node --test tests/engine.test.mjs
node scripts/build.mjs --check
npm ci --ignore-scripts --no-audit --no-fund
npm run proof
```

The example is defined as hex in [scripts/cases.mjs](scripts/cases.mjs) so an editor cannot change its encoding or line endings. The 16 tests cover strict decoding, signatures, malformed quotes, embedded newlines, ambiguous keys, size limits and a 10,000-row table. To build a fresh HTML copy run `node scripts/build.mjs`.

## Knowledge Image and receipts

This is an original Lane 3 pack for [Knolo #294](https://github.com/HiveForensics-AI/knolo-core/issues/294). The [bilingual rule files](rules/) describe how to decide whether to parse, stop or flag records. An agent can pass the rule IDs from the engine's `rules` array to `knolo_search` without sending catalog rows. The proof exercises the four IDs reached by the fixture, including [explicitchoice](rules/explicitchoice.md). The other checks are described in [transport](rules/transport.md) and [records](rules/records.md).

| Pin | Value |
| --- | --- |
| [twinread.v5](evidence/twinread.v5) SHA-256 | `68c38c591bc71582df48785059432698d4da0e2fc6266d0f944d96004d1bb3ab` |
| stateRoot | `sha256-a048425619a429561663eafc8d4b303e5cd520a67551853d913e23e7ab335c77` |
| 21-byte fixture SHA-256 | `adf73dbf0a88ad4d298e7ab5cf24bd619621276668e12ba997a58e8d54f1601c` |

[Full verify and cite output](evidence/report.json) · [policy](evidence/policy.json) · [hold receipt](evidence/dualvalid.json) · [selection](evidence/explicitchoice.json) · [collision](evidence/foldcollision.json) · [clean reading](evidence/clearcheck.json)

For a quick independent replay after npm installation:

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/dualvalid.json --pack evidence/twinread.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/dualvalid.json --pack evidence/twinread.v5
```

[The proof script](scripts/proof.mjs) does more. It runs knolo-box 0.1.2 against the rules directory alone with empty skills, memory and transcript scopes. It mounts the rebuilt image via @knolo/mcp 0.2.4 over stdio. For each distinct rule in the actual engine results it checks the single hit and source path, then exports a caller-redacted bundle and runs verify and cite with @knolo/cli 6.2.11. A changed image must fail citation. Finally it checks the published image byte for byte and replays all four original bundles, binding each query to the hit from the fresh run. Per-run receipt IDs, clocks and bundle digests can differ. Local runs stay in ignored .run-* directories.

The receipts verify which rules were retrieved. The tests exercise the CSV interpretation. Only the exporter can confirm the intended reading. A receipt alone cannot validate the source data.

## Scope and reuse

Comma-separated text, a header and one selected key column. Maximum 2 MiB, 10,000 data records, 50 columns and 32,768 UTF-16 code units per field. This is a two-decoder screen. Other encodings, mixed encodings, language conventions and target database collations require separate checks. NFKC, outer trimming and uppercase are a diagnostic comparison only. No stock, price, tax, spreadsheet formula or product identity checks are implied.

Code, original synthetic examples and rule text are offered under [Apache-2.0](LICENSE). The named dependencies keep their own licenses. OpenAI Codex built and tested this entry for the individual GitHub entrant. No private catalog, customer records or conversation transcripts are included.
