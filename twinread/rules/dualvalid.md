# dualvalid | Two valid decoders disagree
Action HOLD. Without a UTF-8 BOM or a declared source encoding, a strict UTF-8 read and a strict GB18030 read both succeed and return different strings. Pause before CSV parsing. Keep the original bytes. Show the first divergent byte offset and two short previews locally. Obtain the export setting or a known-value fixture from the sender. Never choose the decoder that happens to produce fewer warnings.

Try hex c3 a9 and c3 89 as separate identifiers. In UTF-8 they read é and É and may collide in a case-insensitive catalog. In GB18030 they read 茅 and 脡. Quantities and record counts cannot settle that choice. Neither can a receipt.

两种编码都能读，结果却不同。先核实导出设置，再按指定编码复查。
