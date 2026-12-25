# File and decoder checks

filebounds | HOLD an empty input, more than 2 MiB, NUL bytes or a UTF-16 signature. Obtain a text CSV export. The two-candidate policy covers browser UTF-8 and GB18030 decoders only.

bomconflict | HOLD if EF BB BF leads a file but the UTF-8 body is invalid or the operator explicitly chooses GB18030. Re-export from the source. Never silently fall back.

signedinput | A leading EF BB BF selects UTF-8 in automatic mode when the body passes strict decoding. Consume the initial marker once. Here “signed” means a byte order mark, with no authenticity implication.

decodefault | HOLD if neither decoder works, a declared encoding fails or text already contains U+FFFD or another U+FEFF. Request the original bytes before attempting repair.

sameoutput | The two decoders agree. Continue with the common text, including plain ASCII. This does not establish which application created it.

singlevalid | Only one candidate decodes strictly. Continue conditionally and show the selected decoder. A third encoding or a mixed source can still fool a two-decoder screen.

文件异常时保留字节，优先重新导出。单个候选能通过也有误判的可能。
