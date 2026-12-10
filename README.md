# Audit Desk

## Tests (run before every release)
`test/run-all.sh` — must say **RELEASE GATE: ALL PASS**.
- `test/golden/gen.py` makes fake eBay / AliExpress files with known answers (`test/golden/expected.json`).
- `test/golden.test.js [folder]` checks every monthly figure to the penny, orders without cost, held money, unmatched AliExpress orders, the new screens and that the PDF is only the report.
- Real data is never in this repo: put a folder with the files and its own `expected.json` outside and run `AD_PRIVATE=/that/folder test/run-all.sh`.
