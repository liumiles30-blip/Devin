// TwinRead 1.0 · shared by the browser and the reproducible Node examples.
globalThis.TwinRead = (() => {
  'use strict';
  const encodings = ['utf-8','gb18030'];
  const fold = s => s.normalize('NFKC').trim().toUpperCase();
  const invisible = /[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufffd]/u;

  // Record numbers are logical. A quoted CRLF stays in its original field.
  function parse(s) {
    const out = [];
    let rec = [], val = '', quoted = false, closed = false;
    const fail = t => { throw new Error('记录 ' + (out.length+1) + '：' + t); };
    function field() {
      if(rec.length >= 50) fail('超过 50 列。');
      rec.push(val); val = ''; closed = false;
    }
    function record() {
      field();
      if(out.length > 10000) fail('超过 10,000 条数据。');
      if(out.length && rec.length !== out[0].length) fail('列数与表头不符。');
      out.push(rec); rec = [];
    }
    for(let i=0; i<s.length; i++) {
      const c = s[i];
      if(quoted) {
        if(c !== '"') val += c;
        else if(s[i+1] === '"') { val += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if(c === ',') field();
      else if(c === '\r' || c === '\n') {
        record();
        if(c === '\r' && s[i+1] === '\n') i++;
      } else if(closed) fail('结束引号后应接逗号或换行。');
      else if(c === '"') {
        if(val) fail('非引号字段中出现双引号。');
        quoted = true;
      } else val += c;
      if(val.length > 32768) fail('单元格超过 32,768 个 UTF-16 代码单元。');
    }
    if(quoted) fail('引号未配对。');
    if(rec.length || val || closed) record();
    if(out.length < 2 || out[0].length < 2) fail('请提供逗号分隔的多列表头和至少一条数据。');
    const names = out[0].map(fold);
    if(names.some(x => !x || invisible.test(x)) || new Set(names).size !== names.length)
      throw new Error('表头有空白、不可见字符或归一化后重名的列。');
    return out;
  }

  function inspect(bytes,{encoding='auto', key=0}={}) {
    if(!(bytes instanceof Uint8Array)) throw new TypeError('需要 Uint8Array 字节输入。');
    if(!['auto',...encodings].includes(encoding)) throw new Error('未知编码。');
    const r = {decision:'HOLD',encoding:null,reason:'',candidates:[],header:[],rows:[],findings:[],rules:[]};
    function stop(rule,reason) {
      r.rules.push(rule);
      r.reason = reason;
      r.findings.push({code:rule,row:0,message:reason});
      return r;
    }
    if(!bytes.length || bytes.length>2097152) return stop('filebounds','文件为空或超过 2 MiB。');
    if(bytes.includes(0) || (bytes[0]===255 && bytes[1]===254) || (bytes[0]===254 && bytes[1]===255))
      return stop('filebounds','疑似 UTF-16 或二进制输入，请从源系统重新导出 CSV。');
    const bom = bytes[0]===239 && bytes[1]===187 && bytes[2]===191;
    const body = bom ? bytes.subarray(3) : bytes;
    const dec = {};
    for(const label of encodings) {
      let text;
      const decoder = new TextDecoder(label,{fatal:true,ignoreBOM:true});
      try { text = decoder.decode(body); } catch { text = null; }
      dec[label] = text;
      r.candidates.push({encoding:label,valid:text!==null,preview:text?.slice(0,400)??''});
    }
    const u = dec['utf-8'], g = dec.gb18030;
    const split = u!==null && g!==null && u!==g;
    if(split) {
      // Before the first differing code point, both strings have an equal prefix.
      let at=0;
      while(at<u.length && u[at]===g[at]) at++;
      const byteOffset = new TextEncoder().encode(u.slice(0,at)).length + (bom?3:0);
      r.witness = {byteOffset, hex:Array.from(bytes.slice(byteOffset,byteOffset+12),
          b=>b.toString(16).padStart(2,'0')).join(' ')};
      if(at>280) for(const c of r.candidates) c.preview='…'+dec[c.encoding].slice(at-60,at+300);
    }
    if(bom && (encoding==='gb18030' || u===null))
      return stop('bomconflict','UTF-8 标记与指定编码或文件内容冲突，请向提供方核实。');
    let chosen = encoding;
    if(encoding!=='auto') {
      if(dec[encoding]===null) return stop('decodefault','指定的编码无法严格解码，请检查原始导出。');
      r.rules.push('explicitchoice');
    } else if(bom) {
      chosen='utf-8'; r.rules.push('signedinput');
    } else if(split) {
      return stop('dualvalid','两种编码均可读取，内容不同。首处分歧位于字节偏移 '+r.witness.byteOffset+'（从 0 起）。请核实源系统的导出编码后再选择。');
    } else if(u===null && g===null) return stop('decodefault','两种编码都无法完整读取，请重新导出。');
    else if(u===g) {
      chosen = bytes.every(x=>x<128) ? 'ascii' : 'utf-8';
      r.rules.push('sameoutput');
    } else {
      chosen = u===null ? 'gb18030' : 'utf-8';
      r.rules.push('singlevalid');
    }
    r.encoding = chosen;
    const text = chosen==='ascii' ? u : dec[chosen];
    if(text.includes('\ufffd') || text.includes('\ufeff'))
      return stop('decodefault','发现替代字符或内嵌文件标记，原始内容可能已损坏或拼接。');
    try { [r.header,...r.rows]=parse(text); }
    catch(e) { return stop('recordshape',e.message); }
    if(!Number.isInteger(key) || key<0 || key>=r.header.length)
      return stop('recordshape','请选择文件中存在的商品编码列。');
    const seen = new Map(), groups = new Map();
    function flag(code,row,message) { r.findings.push({code,row,message}); }
    r.rows.forEach((cells,i)=>{
      const row = i+2, id=cells[key], k=fold(id);
      if(!k) { flag('blankkey',row,'商品编码缺失，需从源表补齐。'); return; }
      if(invisible.test(id) || id.trim()!==id || id.normalize('NFKC')!==id)
        flag('keyform',row,'编码含空白、不可见字符或兼容字符，请核对原文。');
      if(/^0[0-9]+$/.test(k) || /^[0-9]{16,}$/.test(k) || /^[+-]?(?:\d+\.?\d*|\.\d+)E[+-]?\d+$/.test(k))
        flag('textonly',row,'存在前导零、长数字或科学计数形式，请按文本核对原始编码。');
      if(!seen.has(id)) seen.set(id,[]);
      seen.get(id).push(row);
      if(!groups.has(k)) groups.set(k,new Set());
      groups.get(k).add(id);
    });
    for(const [id,rows] of seen) {
      const group=groups.get(fold(id));
      if(rows.length>1) for(const row of rows)
        flag('exactrepeat',row,'相同编码出现 '+rows.length+' 次，另见记录 '+(row===rows[0]?rows[1]:rows[0])+'。');
      if(group.size>1) {
        const it=group.values();
        let other=it.next().value;
        if(other===id) other=it.next().value;
        for(const row of rows)
          flag('foldcollision',row,'原文不同，统一字符形式、去除两端空白并转大写后与记录 '+seen.get(other)[0]+' 相同，请勿自动合并。');
      }
    }
    r.findings.sort((a,b)=>a.row-b.row);
    r.rules.push(...new Set(r.findings.map(f=>f.code)));
    r.decision=r.findings.length?'REVIEW':'PASS';
    if(!r.findings.length) r.rules.push('clearcheck');
    r.reason=(encoding!=='auto'?'按手动指定的编码读取。':bom?'已识别 UTF-8 标记。':u===g?'两种解码得到相同文本。':'仅一种候选编码能严格读取，仍请核对源文件。')+
      (r.findings.length?'请复核下列编码风险，数据未改写。':'本次检查未发现编码列异常，请按目标系统要求复核。');
    return r;
  }
  return Object.freeze({inspect});
})();
