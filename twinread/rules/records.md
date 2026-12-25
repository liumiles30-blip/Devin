# Record checks

recordshape | HOLD when the header or key column is unusable, a row has the wrong width, quotes are malformed or size limits are exceeded. Parse comma separators, doubled quotes and quoted line breaks. Count logical records starting with header 1. Require 2 to 50 columns with unique normalized nonblank headings and 1 to 10,000 data records. Limit a field to 32,768 UTF-16 code units.

blankkey | REVIEW a missing or whitespace-only identifier. Never infer it from the adjacent row.

keyform | REVIEW outer whitespace, compatibility forms and selected invisible or control characters. Compare with the original text before trimming or normalizing.

textonly | REVIEW leading zeros, 16 or more digits and scientific notation in a key. Preserve it as a string, then check it against the source. Lost digits cannot be inferred from a rounded display.

exactrepeat | REVIEW all records with the same raw identifier. Repeated values might describe variants or separate stock locations. Request the intended uniqueness scope before deleting a record.

按逻辑记录计数，表头为第 1 条。保留重复项、前导零及完整长编码。
