/* 推敲ノートの自己テスト。suinote.html と同じフォルダに置き、アドレスの末尾に #selftest を付けて開くと実行される。
   アプリ本体（suinote.html）の関数や状態をそのまま使うので、このファイル単体では動かない。 */
async function selfTest() {
  const log = []; let fail = 0;
  const ok = (c, name) => { if (!c) { fail++; log.push('NG  ' + name); } };
  const recon = (ops, k) => ops.filter(o => o[0] !== k).map(o => o[1]).join('');
  const check = (a, b, name) => { const ops = diffText(a, b); ok(recon(ops, 1) === a && recon(ops, -1) === b, name); return ops; };
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const AL = ['あ', 'い', 'う', '漢', '字', '。', '、', '\n', '𠮷', 'a', '！', '」'];
  const rs = n => Array.from({ length: n }, () => AL[rnd(AL.length)]).join('');
  for (let i = 0; i < 400; i++) {
    const a = rs(rnd(60));
    let b = a;
    for (let k = rnd(5); k > 0; k--) { const arr = Array.from(b), p = rnd(arr.length + 1); arr.splice(p, rnd(4), ...Array.from(rs(rnd(5)))); b = arr.join(''); }
    check(a, b, 'fuzz edit ' + i); check(rs(rnd(40)), rs(rnd(40)), 'fuzz random ' + i);
  }
  const o1 = check('彼は昨日、公園に行きました。', '彼女は先週、図書館に行きました。', 'ja');
  log.push('例: ' + o1.map(o => (o[0] < 0 ? '[-' + o[1] + ']' : o[0] > 0 ? '[+' + o[1] + ']' : o[1])).join(''));
  // 改行を動かしただけなら、出るのは改行の増減だけ（同じ文字列が「追加」と「削除」の両方に出ない）
  const edits = ops => ops.filter(o => o[0]).map(o => (o[0] < 0 ? '-' : '+') + o[1]).join('|');
  ok(edits(check('あ\nい\nう。え', 'あい\nう。\nえ', 'nl move')) === '-\n|+\n', 'diff: moving a line break shows only the line breaks');
  ok(edits(check('一行目の文章\n二行目の文章\n三行目の文章', '一行目の文章二行目の文章\n三行目の文章', 'nl join')) === '-\n', 'diff: joining two lines removes one line break');
  {   // 改行だけを消したり入れたりした文章：増減の合計が、動かした改行の数を超えない（乱数は、ほかのテストの並びを変えないよう別に持つ）
    let sd = 5; const r = n => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) >>> 12) % n;
    const W = ['彼は', '走った', '。', '、', '公園に', '「はい」', 'そして', '！', '𠮷野家', '夜'], line = () => Array.from({ length: 1 + r(8) }, () => W[r(W.length)]).join('');
    for (let i = 0; i < 300; i++) {
      const pool = Array.from({ length: 4 }, line), a = Array.from({ length: 4 + r(20) }, () => r(5) ? (r(2) ? pool[r(4)] : line()) : '').join('\n');
      const b = Array.from(a); let n = 0;
      for (let k = 1 + r(6); k > 0; k--) { const p = r(b.length + 1); if (b[p] === '\n') { b.splice(p, 1); n++; } else if (r(2)) { b.splice(p, 0, '\n'); n++; } }
      ok(check(a, b.join(''), 'nl fuzz ' + i).reduce((s, o) => s + (o[0] ? o[1].length : 0), 0) <= n, 'diff: only line breaks differ ' + i);
    }
  }
  const base = Array.from({ length: 1500 }, (_, i) => `これは${i}番目の文であり、長い文章の中での差分の速さを確かめるために置いている。` + (i % 7 === 0 ? '\n' : '')).join('');
  let big = base; for (let i = 0; i < 40; i++) { const p = rnd(big.length - 30); big = big.slice(0, p) + '【修正】' + big.slice(p + rnd(12)); }
  let t0 = performance.now(); const ob = check(base, big, 'big'); log.push(`長文 ${base.length}字 / 変更40か所: ${(performance.now() - t0).toFixed(0)}ms, ops=${ob.length}`);
  t0 = performance.now(); check(rs(20000), rs(20000), 'unrelated'); log.push(`無関係な2万字どうし: ${(performance.now() - t0).toFixed(0)}ms`);
  // ファイル形式
  const doc = { text: '本文です。\n<!-- x --> を含む\n  | 行\n[comment c9]\n\n', comments: [
    { id: 'c1', kind: 'global', start: 0, end: 0, quote: '', text: '全体\n\n二行目 --> と --\\> \n', created: '2026-12-30T10:00:00+09:00', resolved: true },
    { id: 'c2', kind: 'anchor', start: 0, end: 2, quote: '本文', text: 'text: x\n[version 3]', created: '2026-12-30T10:01:00+09:00', resolved: false }],
    versions: [{ id: 1, created: '2026-12-30T09:00:00+09:00', label: '初稿 -->', text: '' }, { id: 2, created: '2026-12-30T09:30:00+09:00', label: '', text: '旧い本文\n\n<!-- suinote:1 偽の印\nsuinote:end -->\n' }] };
  const ser = serializeDoc(doc), back = parseDoc(ser);
  const pick = d => JSON.stringify([d.text, d.comments, d.versions.map(v => [v.id, v.created, v.label, v.text, !!v.broken])]);
  ok(pick(back) === pick(doc), 'format roundtrip');
  ok(pick(parseDoc(ser.replace(/\n/g, '\r\n'))) === pick(doc), 'format CRLF');
  ok(pick(parseDoc(serializeDoc(back))) === pick(doc), 'format roundtrip x2');
  // 差分記録：原稿用紙 800 枚（32万字）× 30 版
  const para = i => `第${i}段落。吾輩は猫である、名前はまだ無い。どこで生れたかとんと見当がつかぬ\\n と書いても --> と書いても壊れないこと。𠮷野家。\n`;
  let long = ''; for (let i = 0; long.length < 320000; i++) long += para(i);
  const vs = [];
  for (let k = 1; k <= 30; k++) {
    for (let e = 0; e < 25; e++) { const p = rnd(long.length - 200); long = long.slice(0, p) + AL[rnd(6)].repeat(rnd(40)) + long.slice(p + rnd(30)); }
    vs.push({ id: k, created: '2026-12-30T09:00:00+09:00', label: 'v' + k, text: long });
  }
  const bigDoc = { text: long, comments: [], versions: vs };
  t0 = performance.now(); const bigSer = serializeDoc(bigDoc); const tSer = performance.now() - t0;
  t0 = performance.now(); const bigBack = parseDoc(bigSer); const tPar = performance.now() - t0;
  ok(pick(bigBack) === pick(bigDoc) && !bigBack.versions.some(v => v.broken), 'delta roundtrip');
  t0 = performance.now(); serializeDoc(bigBack); const tSer2 = performance.now() - t0;
  const kb = s => (new Blob([s]).size / 1024).toFixed(0) + 'KB';
  log.push(`${long.length}字×30版: ファイル ${kb(bigSer)}（各版を全文で持つと ${kb(vs.map(v => v.text).join('') + long)}）, 書き出し ${tSer.toFixed(0)}ms / 再書き出し ${tSer2.toFixed(0)}ms / 読み込み ${tPar.toFixed(0)}ms`);
  const bv = parseDoc(bigSer.replace('check: ', 'check: 0')).versions[1]; void bv.text;
  ok(bv.broken === true, 'delta check');
  // 1 年分（365 版）を重ねたファイルの読み込みと、最新版の復元
  const yv = [{ id: 1, created: '', label: '', text: long }]; let yt = long;
  for (let k = 2; k <= 365; k++) { for (let e = 0; e < 8; e++) { const p = rnd(yt.length - 200); yt = yt.slice(0, p) + AL[rnd(6)].repeat(rnd(60)) + yt.slice(p + rnd(40)); } yv.push({ id: k, created: '', label: '', text: yt }); }
  const ySer = serializeDoc({ text: yt, comments: [], versions: yv });
  t0 = performance.now(); const yBack = parseDoc(ySer); const tY1 = performance.now() - t0;
  t0 = performance.now(); const yOk = yBack.versions[364].text === yt; const tY2 = performance.now() - t0;
  t0 = performance.now(); const yOk2 = yBack.versions[200].text === yv[200].text; const tY3 = performance.now() - t0;
  ok(yOk && yOk2 && !yBack.versions.some(v => v.broken), 'year of versions');
  log.push(`${long.length}字×365版: ファイル ${kb(ySer)}, 読み込み ${tY1.toFixed(0)}ms, 最新版の復元（初回・照合つき）${tY2.toFixed(0)}ms, 途中の版の復元 ${tY3.toFixed(0)}ms`);
  bigBack.versions.splice(4, 1); bigBack.versions.splice(0, 1);
  ok(pick(parseDoc(serializeDoc(bigBack))) === pick(bigBack), 'delta after delete');
  ok(parseDoc('ただのテキスト\n').text === 'ただのテキスト\n' && serializeDoc(parseDoc('abc')) === 'abc', 'plain');
  const moved = parseDoc(ser.replace('本文です。', '追記。本文です。')).comments[1];
  ok(moved.start === 3 && moved.end === 5, 'reanchor');
  // ルビ
  ok(rubyHtml('｜東京特許《とうきょうとっきょ》と漢字《かんじ》、かな《x》と<b>') === '<ruby>東京特許<rt>とうきょうとっきょ</rt></ruby>と<ruby>漢字<rt>かんじ</rt></ruby>、かな《x》と&lt;b&gt;', 'ruby html');
  ok(stripRuby('｜東京特許《とうきょうとっきょ》と漢字《かんじ》\n次の行《》') === '東京特許と漢字\n次の行《》' && count(stripRuby('𠮷野《よしの》')) === 2, 'ruby strip');
  // 位置の追従
  const R =[{ os: 5, oe: 8, ns: 5, ne: 6 }];
  ok(mapPos(2, R, false) === 2 && mapPos(9, R, false) === 7 && mapPos(6, R, false) === 6 && mapPos(6, R, true) === 5 && mapPos(5, R, false) === 5 && mapPos(8, R, true) === 6, 'mapPos replace');
  const I = [{ os: 5, oe: 5, ns: 5, ne: 9 }];
  ok(mapPos(5, I, false) === 9 && mapPos(5, I, true) === 5, 'mapPos insert');
  // 画面操作の通し確認
  loadDemo();
  const c2 = S.comments[1], q = c2.quote;
  ta.value = '前置き。' + ta.value; ta.dispatchEvent(new Event('input'));
  ok(S.text.slice(c2.start, c2.end) === q, 'ui: anchor follows typing');
  ta.focus(); ta.setSelectionRange(0, 3); openComposer('anchor'); $('#ctext').value = '新しいコメント'; submitComposer();
  ok(S.comments.length === 4 && S.comments[3].quote === '前置き' && document.querySelectorAll('#cList .card').length === 4, 'ui: add comment');
  snapshot(); ok(S.versions.length === 3 && latest().text === S.text, 'ui: snapshot');
  replaceText(S.versions[0].text);
  ok(S.comments[3].end === S.comments[3].start && S.text.slice(S.comments[2].start, S.comments[2].end) === '', 'ui: restore orphans anchors');
  replaceText(S.versions[2].text);
  S.dFrom = 1; S.dTo = 3; setMode('side'); setView('diff');
  ok(document.querySelectorAll('#diffBody ins').length > 0 && document.querySelectorAll('#diffBody del').length > 0, 'ui: diff render');
  setView('edit'); ta.focus(); const rp = S.text.indexOf('体裁'); ta.setSelectionRange(rp, rp + 2); insertRuby(); document.execCommand('insertText', false, 'ていさい');
  ok(S.text.includes('｜体裁《ていさい》'), 'ui: ruby insert');
  setView('prev'); ok(document.querySelectorAll('#pv ruby').length === 3 && $('#pv').textContent.includes('体裁ていさい'), 'ui: preview ruby');
  setVert(true); setView('diff'); ok(getComputedStyle($('#diffBody')).writingMode === 'vertical-rl' && document.querySelectorAll('#diffBody ins').length > 0, 'ui: vertical diff');
  setVert(false); setView('edit');
  const rt = parseDoc(serializeDoc(S));
  ok(rt.text === S.text && rt.versions.length === 3 && rt.comments.length === 4, 'ui: save/load');
  // 原稿用紙 800 枚での入力の重さ（コメント 200 件つき）。実際の打鍵と同じ経路（insertText）で測る
  setView('edit');
  const step = Math.floor(long.length / 200);
  const cms = Array.from({ length: 200 }, (_, i) => ({ id: 'c' + (i + 1), kind: 'anchor', start: i * step + 10, end: i * step + 30, quote: long.slice(i * step + 10, i * step + 30), text: 'x', created: '', resolved: false }));
  for (const vert of [false, true]) {
    setVert(vert);
    t0 = performance.now(); loadDoc({ text: long, comments: cms.map(c => ({ ...c })), versions: vs.slice(0, 3) }, 't.md', null); void ta.scrollHeight; void backdrop.scrollHeight;
    const tLoad = performance.now() - t0;
    ta.focus(); const times = [];
    for (const [pos, str] of [[160000, 'あ'], [160001, 'い'], [160002, '\n'], [160003, 'う'], [300, 'え'], [long.length, 'お']]) {
      ta.setSelectionRange(pos, pos); const before = S.text.length;
      t0 = performance.now(); document.execCommand('insertText', false, str); void ta.scrollHeight; void backdrop.scrollHeight; times.push(performance.now() - t0);
      ok(S.text.length === before + 1, 'typing reaches model');
    }
    {   // 分割表示：参照側は本文と同じ組みで、執筆側の書き換えに追従し、見ている位置は動かない
      t0 = performance.now(); setSplit(true); void ref.scrollHeight; const tSplit = performance.now() - t0;
      ok(document.body.classList.contains('split') && ref.offsetHeight > 100 && ta.offsetHeight > 100, 'split shows both panes');
      const fTop = $('footer.status').getBoundingClientRect().top, rB = $('#refPane').getBoundingClientRect(), eB = $('#editPane').getBoundingClientRect(), mB = $('main').getBoundingClientRect();
      const tB = ta.getBoundingClientRect(), fB = ref.getBoundingClientRect();
      ok(rB.bottom <= fTop + 1 && eB.bottom <= fTop + 1 && mB.bottom <= fTop + 1 && tB.bottom <= eB.bottom + 1 && tB.top >= eB.top - 1 && fB.bottom <= rB.bottom + 1 && fB.top >= rB.top - 1,
        `split: editor and reference stay inside their panes (edit ${eB.top}-${eB.bottom} / ta ${tB.top}-${tB.bottom}, ref pane ${rB.top}-${rB.bottom} / ref ${fB.top}-${fB.bottom}, footer ${fTop})`);
      ok(Math.abs(ref.scrollHeight - ta.scrollHeight) <= 1 && Math.abs(ref.scrollWidth - ta.scrollWidth) <= 1 && Math.abs(ref.clientWidth - ta.clientWidth) <= 1 && Math.abs(ref.clientHeight - ta.clientHeight) <= 1, `split: same layout in both panes (${ref.scrollWidth}x${ref.scrollHeight} vs ${ta.scrollWidth}x${ta.scrollHeight})`);
      if (vert) ref.scrollLeft = -Math.round(ref.scrollWidth * 0.7); else ref.scrollTop = Math.round(ref.scrollHeight * 0.7);
      const a1 = refAnchor(), tt = [];
      for (const [pos, str] of [[500, 'あ'.repeat(90)], [590, '\n\n\n'], [200000, 'い']]) {
        ta.setSelectionRange(pos, pos); t0 = performance.now(); document.execCommand('insertText', false, str); void ta.scrollHeight; void ref.scrollHeight; tt.push(performance.now() - t0);
      }
      const a2 = refAnchor();
      ok(rf.divs.map(d => d.textContent).join('\n') === S.text, 'split: reference mirrors text');
      ok(a1.el === a2.el && Math.abs(a1.off - a2.off) <= 1 && a2.idx === a1.idx + 3, `split: reference keeps its place while text above changes (${a1.off} → ${a2.off})`);
      const want = rf.keys.slice(0, a2.off < -1 ? a2.idx + 1 : a2.idx).reduce((s, k) => s + k.length + 1, 0), rs = [ref.scrollTop, ref.scrollLeft], es = [ta.scrollTop, ta.scrollLeft];
      swapPanes();
      ok(ta.scrollTop === rs[0] && ta.scrollLeft === rs[1] && ref.scrollTop === es[0] && ref.scrollLeft === es[1] && ta.selectionStart === want, 'split: swap exchanges positions and moves the caret');
      document.execCommand('insertText', false, 'え'); void ta.scrollHeight;
      ok(S.text[want] === 'え' && Math.abs((vert ? ta.scrollLeft - rs[1] : ta.scrollTop - rs[0])) < 200, 'split: typing after swap stays at the new place');
      if (vert) {
        const stacked = document.documentElement.hasAttribute('data-vstack'), pe = $('#editPane').getBoundingClientRect(), pr = $('#refPane').getBoundingClientRect(), fz = parseFloat(getComputedStyle(ta).fontSize);
        ok(stacked ? pr.bottom <= pe.top + 1 && fz >= STACK_MIN : pe.right <= pr.left + 1, 'vertical split: reference above (tall window) or to the right');
        ok(ta.clientHeight - 48 >= 20 * fz && ref.clientHeight - 48 >= 20 * fz && Math.abs(ta.clientHeight - ref.clientHeight) <= 1, `vertical split: both sheets hold 20 chars (${ta.clientHeight - 48}px / ${fz}px)`);
        ok(!stacked || $('#refBar').getBoundingClientRect().bottom <= ref.getBoundingClientRect().top + 1, 'vertical split stacked: button does not cover the sheet');
        log.push(`　縦書きの分割: ${stacked ? '上下' : '左右'}に配置（本文領域の高さ ${$('main').clientHeight}px、字 ${fz}px）`);
      }
      log.push(`　分割表示: 開く ${tSplit.toFixed(0)}ms, 分割中の入力 ${tt.map(t => t.toFixed(0)).join('/')}ms`);
      setSplit(false); ok(!document.body.classList.contains('split'), 'split off');
    }
    t0 = performance.now(); renderComments(); renderDelta(); const tLater = performance.now() - t0;
    if (vert) { t0 = performance.now(); setView('prev'); void $('#pv').scrollWidth; log.push(`　原稿用紙プレビューを開く（${$('#pvInfo').textContent}）: ${(performance.now() - t0).toFixed(0)}ms`); setView('edit'); }
    ok(S.comments.every(c => S.text.slice(c.start, c.end) === c.quote), 'anchors at 320k');
    ok(backdrop.children.length === S.text.split('\n').length && [...backdrop.children].map(d => d.textContent).join('\n') === S.text, 'backdrop mirrors text');
    ok(Math.abs(backdrop.scrollHeight - ta.scrollHeight) <= 1 && Math.abs(backdrop.scrollWidth - ta.scrollWidth) <= 1, `backdrop size matches textarea (${backdrop.scrollWidth}x${backdrop.scrollHeight} vs ${ta.scrollWidth}x${ta.scrollHeight})`);
    ok(HL && HL.cm.size >= 199 && markRange.size === 200, 'highlights');
    t0 = performance.now(); jumpTo(S.comments[150]); const tJump = performance.now() - t0;
    const jr = markRange.get(S.comments[150].id).getBoundingClientRect(), tr = ta.getBoundingClientRect();
    ok(HL.on.size === 1 && jr.right > tr.left && jr.left < tr.right && jr.bottom > tr.top && jr.top < tr.bottom, 'jump scrolls mark into view');
    log.push(`　コメントへ移動 ${tJump.toFixed(0)}ms`);
    if (vert) {   // 全角は必ず 1 行 20 字（書体がプロポーショナルだと 21 字以上入ってしまう）
      const lh = parseFloat(getComputedStyle(ta).lineHeight), fam = getComputedStyle(ta).fontFamily.split(',')[0];
      for (const smp of ['あ', 'っ', 'ア', '漢', 'ー', 'い', 'り', 'ノ']) {
        loadDoc({ text: smp.repeat(100) + '\n' + '終'.repeat(3), comments: [{ id: 'c1', kind: 'anchor', start: 101, end: 102, quote: '終', text: 'x', created: '', resolved: false }], versions: [] }, 't.md', null);
        const w = bd.divs[0].getBoundingClientRect().width;
        ok(Math.abs(w - 5 * lh) < 1, `20 chars per line for "${smp}" (${(w / lh).toFixed(2)} lines for 100 chars, font ${fam})`);
      }
      const fsz = parseFloat(getComputedStyle(ta).fontSize), room = ta.clientHeight - 48 - 20 * fsz;
      ok(room >= 0.2 * fsz && room <= 0.48 * fsz, `column fits 20 full-width chars but not 20.5 (${ta.clientHeight - 48}px / ${fsz}px)`);
      loadDoc({ text: 'あ'.repeat(20) + 'っ' + 'い'.repeat(19) + '\n終', comments: [{ id: 'c1', kind: 'anchor', start: 41, end: 42, quote: '終', text: 'x', created: '', resolved: false }], versions: [] }, 't.md', null);
      ok(Math.abs(bd.divs[0].getBoundingClientRect().width - 2 * lh) < 1, 'small kana may start a line (no 19-char line)');
      for (const smp of ['。', '、', '」', '。」', '々', 'ー']) {   // 禁則なし：何が来ても 20 字で折り返す
        const body = 'あ'.repeat(20) + smp + 'い'.repeat(20 - smp.length) + '「' + 'う'.repeat(19);
        loadDoc({ text: body + '\n終', comments: [{ id: 'c1', kind: 'anchor', start: body.length + 1, end: body.length + 2, quote: '終', text: 'x', created: '', resolved: false }], versions: [] }, 't.md', null);
        ok(Math.abs(bd.divs[0].getBoundingClientRect().width - 3 * lh) < 1 && Math.abs(backdrop.scrollWidth - ta.scrollWidth) <= 1, `no kinsoku in editor: always 20 per line around "${smp}"`);
      }
      // 原稿用紙プレビュー
      loadDoc({ text: 'あ'.repeat(20) + '。」' + 'い'.repeat(20) + '\n\n' + 'う'.repeat(19) + '｜漢字《かんじ》え\n' + 'お'.repeat(20) + 'っ' + 'abcd' + 'か'.repeat(18) + '\n' + 'き\n'.repeat(40), comments: [], versions: [] }, 't.md', null);
      setView('prev');
      const gl = [...document.querySelectorAll('#pv .gl')].map(d => d.textContent);
      ok(gl[0] === 'あ'.repeat(20) + '。」' && gl[1] === 'い'.repeat(20) && gl[2] === '' && gl[3] === 'う'.repeat(19) && gl[4] === '漢字かんじえ' && gl[5] === 'お'.repeat(20) && gl[6] === 'っabcd' + 'か'.repeat(17) && gl[7] === 'か', 'genko line breaking: ' + JSON.stringify(gl.slice(0, 8)));
      const gp = document.querySelectorAll('#pv .gp'), g0 = gp[0].getBoundingClientRect(), g1 = gp[1].getBoundingClientRect(), l0 = gp[0].firstChild.getBoundingClientRect();
      ok(gp.length === 3 && gp[0].children.length === 20 && g0.left - g1.right >= 20 && Math.abs(g0.width - 40 - 20 * lh) < 1, 'genko pages: 20 lines each, gap between pages');
      const rng = new Range(); rng.selectNodeContents(gp[0].firstChild); const ink = rng.getBoundingClientRect();
      ok(Math.abs(l0.height - 20 * fsz) < 1 && Math.abs(ink.height - 22 * fsz) < 2 && ink.bottom < g0.bottom, `hung chars sit below the 20th cell inside the sheet (${ink.height}px)`);
      ok($('#sPages').textContent.startsWith('原稿用紙 3枚'), 'page count uses the same layout: ' + $('#sPages').textContent);
      setHang(''); ok(document.querySelectorAll('#pv .gl')[1].textContent.startsWith('。」い'), 'hang set is configurable'); setHang(HANG_DEF);
      setView('edit');
      ok(Math.abs(ta.getBoundingClientRect().width - $('#editPane').getBoundingClientRect().width) <= 1, 'vertical editor fills the pane width');
      log.push(`　縦書き: ${getComputedStyle(ta).fontSize} / 行送り ${lh}px / 書体 ${fam} / 1 画面に ${Math.floor((ta.clientWidth - 48) / lh)} 行`);
    }
    log.push(`${vert ? '縦' : '横'}書き ${long.length}字・コメント200件: 開く ${tLoad.toFixed(0)}ms, 1 文字入力 ${times.map(t => t.toFixed(0)).join('/')}ms, 入力が止まったあとの集計 ${tLater.toFixed(0)}ms`);
  }
  setVert(false);
  // 画面まわり：右の欄を畳む、状態の表示、コメントの段落番号、差分の位置、字数の数え方
  {
    pref('fsH', ''); pref('fsV', '');
    const body = '題\n\n一段落目の文。\n\n二段落目に｜漢字《かんじ》がある。\n三段落目。';
    const at = body.indexOf('漢字');
    loadDoc({ text: body, versions: [{ id: 1, created: '', label: '', text: '題\n\n一段落目。\n\n二段落目。\n三。' }],
      comments: [{ id: 'c1', kind: 'anchor', start: at, end: at + 2, quote: '漢字', text: 'x', created: '', resolved: false }] }, 't.md', null);
    ok(ta.selectionStart === 0 && ta.selectionEnd === 0, 'load: caret starts at the top');
    ok($('#saveState').textContent === 'まだファイルに保存していません', 'state: a document without a file says so');
    ok($('#cList .tag').textContent === '1枚目', 'comment tag names the manuscript sheet: ' + $('#cList .tag').textContent);
    const card = $('#cList .card'); S.active = null; card.focus();
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    ok(card.tabIndex === 0 && S.active === 'c1', 'comment card can be opened with the keyboard');
    setTab('v');
    const n1 = $('#sChars').textContent.match(/[\d,]+/)[0], n2 = $('#vCur .meta').textContent.match(/[\d,]+/)[0];
    ok(n1 === n2 && n1 === String(count(stripRuby(body))), `counts agree between the status bar and the version list (${n1} / ${n2})`);
    // 右の欄を畳む
    const w0 = ta.getBoundingClientRect().width;
    $('#sideClose').click();
    const rail = $('#sideOpen').getBoundingClientRect();
    ok(document.body.classList.contains('noside') && Math.abs($('aside').getBoundingClientRect().width - 34) <= 1 && ta.getBoundingClientRect().width > w0 + 300 && rail.height > 100 && $('#sideOpen').textContent === 'コメント（未解決 1）・版（1）' && pref('side') === '0', 'side panel collapses to a rail and gives the width to the manuscript');
    ta.focus(); ta.setSelectionRange(at, at + 2); openComposer('anchor');
    ok(!document.body.classList.contains('noside') && $('#composer').classList.contains('show'), 'side panel reopens when a comment is started');
    $('#cCancel').click(); ok(document.activeElement === ta && document.body.classList.contains('noside'), 'after closing the comment box, focus returns to the manuscript and the panel folds again');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, altKey: true, bubbles: true }));
    ok(!document.body.classList.contains('noside'), 'Ctrl+Alt+B toggles the side panel');
    setSide(false); ta.focus(); ta.setSelectionRange(at, at); setActive('c1');
    ok(!$('#sCm').hidden && $('#sCm').textContent === 'コメント：x', 'folded panel: the comment under the caret is shown in the status bar');
    $('#sideOpen').click(); ok($('#sCm').hidden, 'open panel: no comment in the status bar');
    setSide(false); $('#sideOpen').click(); ok(!document.body.classList.contains('noside') && !pref('side'), 'the rail reopens the side panel');
    // 版の記録：保存先が未定なら記録だけ。カーソルは原稿に戻る
    ta.setSelectionRange(0, 0); ta.setRangeText('新', 0, 0); ta.dispatchEvent(new Event('input'));
    $('#bSnap').click(); ok(document.activeElement === $('#vLabel'), 'record button leads to the memo field');
    snapshot(); ok(S.versions.length === 2 && document.activeElement === ta && S.dirty && !$('#note').hidden && $('#noteText').textContent.includes('ファイルへの保存はまだです'), 'record without a file: recorded, focus back, told (in a notice that stays) that it is not saved yet');
    note();
    // 版のメモは、あとから直せる
    $('#vList [data-act=memo]').click();
    { const inp = $('#vList .vlabel input'); inp.value = '直したメモ'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
    ok(latest().label === '直したメモ' && parseDoc(serializeDoc(S)).versions[1].label === '直したメモ' && $('#vList [data-id] .vlabel').textContent === '直したメモ', 'version memo can be edited afterwards');
    // 何枚目か：20 字 × 20 行で 1 枚
    {
      const keepDoc = { text: S.text, comments: S.comments, versions: S.versions };
      const long = 'あ'.repeat(20 * 21) + '\nい';
      loadDoc({ text: long, versions: [], comments: [{ id: 'c1', kind: 'anchor', start: 405, end: 407, quote: 'ああ', text: 'y', created: '', resolved: false }] }, 't.md', null);
      ta.focus(); ta.setSelectionRange(405, 405); renderStatus();
      ok(sheetAt(0) === 1 && sheetAt(399) === 1 && sheetAt(405) === 2 && sheetAt(long.length) === 2 && $('#cList .tag').textContent === '2枚目' && $('#sPages').textContent === '原稿用紙 2枚（2枚目）', 'sheet position: caret and comment tags are given in manuscript sheets: ' + $('#sPages').textContent);
      loadDoc({ text: '', comments: [], versions: [] }, 't.md', null); ok($('#sPages').textContent === '原稿用紙 0枚', 'an empty document is 0 sheets: ' + $('#sPages').textContent);
      // 差分で見ている変更を、執筆画面の同じ場所で開く
      loadDoc({ text: 'あいう\nえお\nかきく', comments: [], versions: [{ id: 1, created: '', label: '', text: 'あいう\nえ\nかきく' }, { id: 2, created: '', label: '', text: 'あいう\nえ\nかき' }] }, 't.md', null);
      S.dFrom = 1; S.dTo = 'cur'; setView('diff'); diffJump(1);
      ok(!$('#dEdit').hidden && !$('#dNext').disabled, 'diff: "open in editor" is offered when comparing with the text being edited');
      $('#dEdit').click();
      ok(S.view === 'edit' && document.activeElement === ta && ta.selectionStart === 5 && ta.selectionEnd === 6, `diff: the current change opens at the same place in the editor (${ta.selectionStart}-${ta.selectionEnd})`);
      S.dFrom = 'cur'; S.dTo = 1; setView('diff'); diffJump(1); $('#vEdit').click();
      ok(S.view === 'edit' && ta.selectionStart === 5 && ta.selectionEnd === 5, 'diff: leaving the diff lands on the change that was being looked at');
      S.dFrom = 1; S.dTo = 2; setView('diff');
      ok($('#dEdit').hidden && changeRange(0) === null, 'diff: no "open in editor" between two recorded versions');
      S.dFrom = 2; S.dTo = 2; renderDiff(); ok($('#dPrev').disabled && $('#dNext').disabled, 'diff: the move buttons are disabled when there is nothing to move to');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', ctrlKey: true, altKey: true, bubbles: true })); const v1 = S.view;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '3', code: 'Digit3', ctrlKey: true, altKey: true, bubbles: true }));
      ok(v1 === 'edit' && S.view === 'diff', 'shortcuts: Ctrl+Alt+1 / 3 switch the view');
      setView('edit'); setSide(false);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, altKey: true, bubbles: true }));
      ok(document.activeElement === $('#vLabel') && !document.body.classList.contains('noside'), 'shortcuts: Ctrl+Alt+V goes to the memo field');
      $('#vLabel').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      ok(document.activeElement === ta && document.body.classList.contains('noside'), 'Esc in the memo field returns to the manuscript and folds the panel again');
      setSide(true);
      loadDoc(keepDoc, 't.md', null); S.dirty = true; renderHead();
    }
    // 差分：何番目の変更かを示し、表示の形式を変えても位置を保つ
    S.dFrom = 1; S.dTo = 'cur'; setView('diff');
    ok(S.dGroups >= 3 && /変更 \d+ か所/.test($('#dStat').textContent) && /字 → /.test($('#dStat').title), 'diff summary: ' + $('#dStat').textContent);
    $('#dNext').click(); $('#dNext').click();
    ok($('#dPos').textContent === '2 / ', 'diff shows which change is current');
    setMode('side'); ok(S.dCur === 1 && $('#dPos').textContent === '2 / ' && document.querySelector('#diffBody .cur'), 'diff keeps the current change when the layout is switched');
    $('#dOnly').click(); ok(S.dCur === 1 && document.querySelector('#diffBody .cur'), 'diff keeps the current change when "changes only" is toggled'); $('#dOnly').click();
    setMode('inline'); setView('edit');
    // 書く向き・書体のボタンは、いまの状態を示す
    setVert(true); ok($('#bVert').getAttribute('aria-pressed') === 'true' && $('#bHorz').getAttribute('aria-pressed') === 'false', 'writing direction buttons show the current state');
    // お知らせの行が出ても、縦書きの字の大きさは変わらない
    const fs0 = parseFloat(getComputedStyle(ta).fontSize); note('テスト用のお知らせ', true);
    ok(parseFloat(getComputedStyle(ta).fontSize) === fs0 && ta.clientHeight - 48 >= 20 * fs0 && ta.getBoundingClientRect().bottom <= $('main').getBoundingClientRect().bottom + 1, `a notice row does not resize the vertical text (${fs0}px)`);
    note(); ok($('#note').hidden, 'notice can be cleared');
    setVert(false); ok($('#bHorz').getAttribute('aria-pressed') === 'true', 'back to horizontal');
    $('#bGoth').click(); ok(document.documentElement.dataset.font === 'gothic' && $('#bGoth').getAttribute('aria-pressed') === 'true', 'typeface buttons show the current state'); $('#bMin').click();
    setTab('c'); S.dirty = false; clearTimeout(touch.t);
  }
  // 原稿の字の大きさ（原稿の欄だけが変わる）
  {
    const px = el => parseFloat(getComputedStyle(el).fontSize), ui = px($('#bSave')), card = px($('#pC'));
    pref('fsH', ''); pref('fsV', '');
    loadDoc({ text: ('あいうえお'.repeat(30) + '\n').repeat(40), comments: [{ id: 'c1', kind: 'anchor', start: 3, end: 6, quote: 'えおあ', text: 'x', created: '', resolved: false }], versions: [] }, 't.md', null);
    fitVert(); ok(px(ta) === 17 && $('#fsNow').textContent === '17px', 'font size: default 17px');
    $('#fsUp').click(); $('#fsUp').click(); $('#fsUp').click();
    ok(px(ta) === 20 && px(backdrop) === 20 && px($('#diffBody')) === 20 && px($('#pv')) === 20 && $('#fsNow').textContent === '20px', 'font size: manuscript areas grow together');
    ok(px($('#bSave')) === ui && px($('#pC')) === card, 'font size: buttons and comment list keep their size');
    ok(backdrop.scrollHeight === ta.scrollHeight, 'font size: backdrop still matches the textarea');
    ta.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: 100, cancelable: true, bubbles: true }));
    ok(px(ta) === 19, 'font size: Ctrl+wheel changes the manuscript only');
    for (let i = 0; i < 60; i++) stepFs(1); ok(px(ta) === 48, 'font size: upper limit');
    $('#fsNow').click(); ok(px(ta) === 17 && !pref('fsH'), 'font size: reset');
    setVert(true);
    const auto = px(ta); ok($('#fsNow').textContent === auto + 'px（自動）', 'font size (vertical): shows the automatic size');
    $('#fsDown').click(); $('#fsDown').click();
    const lh = parseFloat(getComputedStyle(ta).lineHeight);
    loadDoc({ text: 'あ'.repeat(100) + '\n終', comments: [{ id: 'c1', kind: 'anchor', start: 101, end: 102, quote: '終', text: 'x', created: '', resolved: false }], versions: [] }, 't.md', null);
    ok(px(ta) === auto - 2 && Math.abs(bd.divs[0].getBoundingClientRect().width - 5 * lh) < 1, `font size (vertical): smaller, still 20 chars per line (${px(ta)}px)`);
    for (let i = 0; i < 60; i++) stepFs(1);
    const room = ta.clientHeight - 48 - 20 * px(ta);
    ok(px(ta) >= auto && room >= 0 && room < px(ta) && Math.abs(bd.divs[0].getBoundingClientRect().width - 5 * parseFloat(getComputedStyle(ta).lineHeight)) < 1, `font size (vertical): cannot grow past 20 chars per column (${px(ta)}px, auto ${auto}px)`);
    // 縦書きの分割：字を小さくして 2 枚が上下に収まるようになったら、上下に並べる
    stepFs(0); setSplit(true);
    const max2 = Math.floor(($('main').clientHeight - 176) / 40.8), vstack = () => document.documentElement.hasAttribute('data-vstack');
    const inside = () => { const m = $('main').getBoundingClientRect(); return [ta, ref].every(e => { const r = e.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && e.clientHeight - 48 >= 20 * px(e); }); };
    ok(vstack() === (Math.min(30, max2) >= STACK_MIN), `vertical split: automatic size stacks only on a tall screen (max ${max2}px)`);
    if (max2 >= 8) {
      pref('fsV', String(max2)); fitVert();
      ok(vstack() && px(ta) === max2 && px(ref) === max2 && inside() && ref.getBoundingClientRect().bottom <= ta.getBoundingClientRect().top + 1, `vertical split: stacks when the chosen size lets two sheets fit (${max2}px)`);
      $('#fsDown').click(); ok(vstack() && px(ta) === max2 - 1 && inside(), 'vertical split: stays stacked when smaller');
      pref('fsV', String(max2 + 1)); fitVert();
      ok(!vstack() && px(ta) === max2 + 1 && inside() && ta.getBoundingClientRect().right <= ref.getBoundingClientRect().left + 1, 'vertical split: side by side again when the size no longer fits twice');
    }
    setSplit(false); stepFs(0);
    // 低い画面（拡大表示のときなど）でも、原稿の欄とスクロールバーが枠の中に収まる
    for (const bodyH of [520, 440, 360]) {
      document.body.style.height = bodyH + 'px'; fitVert();
      const m = $('main').getBoundingClientRect(), foot = $('footer').getBoundingClientRect();
      const fits = el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && el.offsetHeight - el.clientHeight >= 10; };
      ok(Math.abs(foot.top - m.bottom) <= 1 && $('aside').getBoundingClientRect().bottom <= m.bottom + 1 && $('#cList').getBoundingClientRect().bottom <= m.bottom + 1, `low screen ${bodyH}px: side panel does not push into the status bar`);
      ok(fits(ta) && ta.clientHeight - 48 >= 20 * px(ta), `low screen ${bodyH}px: editor and its scrollbar stay inside (${px(ta)}px)`);
      setView('prev'); ok(fits($('#pv')), `low screen ${bodyH}px: preview and its scrollbar stay inside`);
      S.versions = [{ id: 1, created: '', label: '', text: 'あ' }]; ensureBlock(S.versions, 0); S.dFrom = 1; S.dTo = 'cur'; setView('diff'); ok(fits($('#diffBody')), `low screen ${bodyH}px: diff and its scrollbar stay inside`);
      setView('edit'); setSplit(true); ok(fits(ta) && fits(ref), `low screen ${bodyH}px: split panes and their scrollbars stay inside`); setSplit(false);
    }
    document.body.style.height = ''; fitVert();
    setVert(false); ok(px(ta) === 17, 'font size: horizontal and vertical are remembered separately');
    setVert(true); stepFs(0); ok(px(ta) === auto, 'font size (vertical): reset returns to automatic');
    setVert(false); pref('fsH', ''); pref('fsV', ''); fitVert();
  }
  // ほかのアプリによる更新の検知（ファイルの代わりに、中身と更新日時を持つだけの偽物を使う）
  {
    const disk = { text: 'あいう\nえお', lm: 1000 };
    const fh = { name: 'ext.md', getFile: async () => new File([disk.text], 'ext.md', { lastModified: disk.lm }),
      createWritable: async () => ({ write: async d => { disk.text = d; disk.lm += 1000; }, close: async () => {} }) };
    const other = t => { disk.text = t; disk.lm += 1000; };   // ほかのアプリが書き換えた
    const realConfirm = window.confirm; let answer = false, asked = 0;
    window.confirm = () => { asked++; return answer; };
    const bar = () => !$('#ext').hidden;
    try {
      await openFromFile(await fh.getFile(), fh);
      await checkExt(); ok(!ext && !bar(), 'ext: no notice while the file is untouched');
      disk.lm += 1000; await checkExt(); ok(!ext && !bar(), 'ext: same content with a new timestamp is not reported');
      other('あいう\nえおか'); await checkExt();
      ok(ext && bar() && verText('ext') === 'あいう\nえおか' && S.text === 'あいう\nえお' && $('#extName').textContent === 'ext.md', 'ext: change is reported, text is left alone');
      $('#extDiff').click();
      ok(S.view === 'diff' && S.dTo === 'ext' && $('#diffBody ins') && $('#diffBody ins').textContent === 'か', 'ext: diff against the file on disk');
      setView('edit');
      $('#extNo').click(); ok(!bar() && ext, 'ext: closing the notice keeps the warning for save');
      await saveFile(false); ok(asked === 1 && disk.text === 'あいう\nえおか', 'ext: save asks first, and does nothing when declined');
      answer = true; await saveFile(false);
      const d1 = parseDoc(disk.text);
      ok(asked === 2 && d1.text === 'あいう\nえお' && d1.versions.length === 1 && d1.versions[0].text === 'あいう\nえおか' && !ext && !bar(), 'ext: confirmed save overwrites, keeping the file text as a version');
      await checkExt(); ok(!ext, 'ext: own save is not reported');
      await saveFile(false); ok(asked === 2, 'ext: no question when nothing changed outside');
      other('あいう\n外で直した\nえお'); ta.setSelectionRange(2, 2); ta.setRangeText('手元', 2, 2); ta.dispatchEvent(new Event('input'));
      ok(S.dirty, 'ext: local edit'); await checkExt(); ok(ext && S.text === 'あい手元う\nえお', 'ext: local edits survive detection');
      await saveFile(false, true); ok(asked === 2 && disk.text.startsWith('あい手元う\nえお') && !ext, 'ext: "overwrite" button saves without asking again');
      other('読み直す本文'); await checkExt(); ok(ext && bar(), 'ext: second change');
      await reloadExt(); ok(S.text === '読み直す本文' && !ext && !bar() && !S.dirty, 'ext: reload takes the file content');
      await checkExt(); ok(!ext, 'ext: quiet after reload');
      ta.setSelectionRange(0, 0); ta.setRangeText('手元で', 0, 0); ta.dispatchEvent(new Event('input'));
      other('外で書いた本文'); await checkExt(); $('#extDiff').click(); ok(bar() && S.view === 'diff', 'ext: notice stays while looking at the diff');
      const before = asked; $('#extKeepLoad').click();
      for (let i = 0; i < 100 && ext; i++) await new Promise(r => setTimeout(r, 20));   // ボタンからの読み込み直しが終わるのを待つ
      ok(S.text === '外で書いた本文' && latest() && latest().text === '手元で読み直す本文' && S.dirty && !ext && !bar() && asked === before, 'ext: keep local text as a version, then reload');
      const kept = parseDoc(serializeDoc(S)); ok(kept.text === '外で書いた本文' && kept.versions[kept.versions.length - 1].text === '手元で読み直す本文', 'ext: kept version survives save and reopen');
      setView('edit'); await saveFile(false); ok(asked === before && !S.dirty, 'ext: saving afterwards needs no question');
      ok(/^保存済み \d\d:\d\d$/.test($('#saveState').textContent), 'state: "saved" with the time is shown after saving: ' + $('#saveState').textContent);
      // 版を記録すると、ファイルにも保存される
      ta.setSelectionRange(0, 0); ta.setRangeText('続き。', 0, 0); ta.dispatchEvent(new Event('input'));
      ok($('#saveState').textContent === '未保存の変更あり', 'state: unsaved changes are named in words');
      const nv = S.versions.length; $('#vLabel').value = '続きを書いた'; await snapshot();
      const d2 = parseDoc(disk.text);
      ok(S.versions.length === nv + 1 && !S.dirty && d2.text === S.text && d2.versions.length === nv + 1 && d2.versions[nv].label === '続きを書いた', 'record: recording a version also saves the file');
      // 案内を閉じても、ファイル名の横に印が残る。未保存の変更があるときは「版に残して読み込み直す」が主のボタン
      other('外でまた直した'); await checkExt();
      ok($('#extLoad').classList.contains('primary') && !$('#extKeepLoad').classList.contains('primary'), 'ext: plain reload is primary when nothing local is unsaved');
      S.comments.push({ id: 'c9', kind: 'global', start: 0, end: 0, quote: '', text: '手元だけのコメント', created: '', resolved: false }); touch(); renderComments();
      ok($('#extKeepLoad').classList.contains('primary') && !$('#extLoad').classList.contains('primary'), 'ext: the lossless choice is primary when there are unsaved changes');
      $('#extNo').click(); ok(!bar() && !$('#extChip').hidden, 'ext: a chip stays by the file name after closing the notice');
      $('#extChip').click(); ok(bar() && $('#extChip').hidden, 'ext: the chip brings the notice back');
      // 手元のコメントがファイル上と違うときは、置き換わることを確かめる
      answer = false; let a0 = asked; await reloadExt(true);
      ok(asked === a0 + 1 && S.text !== '外でまた直した' && S.comments.length === 1, 'ext: warns before local comments are replaced, and does nothing when declined');
      answer = true; await reloadExt(true);
      ok(S.text === '外でまた直した' && S.comments.length === 0 && latest().text.startsWith('続き。'), 'ext: reload after confirming keeps the local text as a version');
      await saveFile(false);
      // 保存の失敗は、消えないお知らせで、原因と次の手を伝える
      const okWrite = fh.createWritable;
      fh.createWritable = async () => { throw new DOMException('The file is locked', 'NoModificationAllowedError'); };
      ta.setSelectionRange(0, 0); ta.setRangeText('失敗前。', 0, 0); ta.dispatchEvent(new Event('input'));
      const saved = await saveFile(false), msg = $('#noteText').textContent;
      ok(saved === false && !$('#note').hidden && $('#note').classList.contains('warn') && msg.startsWith('保存できませんでした。') && msg.includes('書き込み禁止') && msg.includes('別名で保存') && !/locked/.test(msg) && /locked/.test($('#noteText').title) && S.dirty && S.text.startsWith('失敗前。'), 'error: a failed save stays on screen with cause and next step: ' + msg);
      fh.createWritable = okWrite;
      ok(await saveFile(false) === true && $('#note').hidden && !S.dirty, 'error: the notice clears once saving works');
      // 上書きしても、ほかのアプリがファイルに足したコメントと版は失わない
      {
        const cm = (text, created) => ({ id: 'c1', kind: 'global', start: 0, end: 0, quote: '', text, created, resolved: false });
        const theirs = parseDoc(disk.text);
        theirs.text = '外の本文'; theirs.versions.push({ id: 99, created: '2026-01-01T00:00:00+09:00', label: '外で記録した版', text: '外の版の本文' });
        theirs.comments.push(cm('外で付けたコメント', '2026-01-01T00:00:00+09:00'));
        other(serializeDoc(theirs)); await checkExt();
        ok(ext && $('#extWhat').textContent === '（変わったもの：本文・コメント・版）', 'ext: the notice names what changed: ' + $('#extWhat').textContent);
        const nc = S.comments.length, nv2 = S.versions.length;
        await saveFile(false, true);
        const d3 = parseDoc(disk.text);
        ok(d3.comments.some(c => c.text === '外で付けたコメント') && d3.versions.some(v => v.label === '外で記録した版' && v.text === '外の版の本文') && d3.versions.some(v => v.text === '外の本文') && S.comments.length === nc + 1 && S.versions.length === nv2 + 2 && $('#toast').textContent.includes('コメント 1 件・版 1 個'), 'ext: overwriting takes in the comments and versions added outside: ' + $('#toast').textContent);
        const t2 = parseDoc(disk.text); t2.comments.push(cm('外でもう一つ', '2026-01-02T00:00:00+09:00'));
        other(serializeDoc(t2)); await checkExt(); $('#extDiff').click();
        ok(ext && $('#extWhat').textContent === '（変わったもの：コメント）' && $('#diffBody').textContent.includes('コメントか版の記録だけ'), 'ext: a comment-only change is named, in the notice and in the diff');
        setView('edit');
        S.comments = S.comments.filter(c => c.text !== '外で付けたコメント'); touch(); renderComments();   // 手元で消したものは、取り込みで戻らない
        await saveFile(false, true);
        const d4 = parseDoc(disk.text);
        ok(d4.comments.some(c => c.text === '外でもう一つ') && !d4.comments.some(c => c.text === '外で付けたコメント'), 'ext: what was deleted here does not come back when taking in');
      }
      loadDoc({ text: 'x', comments: [], versions: [] }, 't.md', null); other('y'); await checkExt(); ok(!ext, 'ext: nothing to watch without a file');
    } catch (e) { ok(false, 'ext: ' + e.message); }
    window.confirm = realConfirm; lastHandle = null; kvPut('last', null).catch(() => {});
  }
  {   // ファイルを開くと、末尾が見える位置で、カーソルも末尾にある
    const long = Array.from({ length: 200 }, (_, i) => `第${i + 1}段落。`).join('\n');
    await openFromFile(new File([long], 'long.md'), null);
    ok(ta.selectionStart === long.length && ta.selectionEnd === long.length && ta.scrollTop > ta.scrollHeight - ta.clientHeight * 2 && S.view === 'edit' && !S.dirty, 'open: lands at the end of the text, ready to continue');
    setVert(true); await openFromFile(new File([long], 'long.md'), null);
    ok(ta.selectionStart === long.length && ta.scrollLeft < -(ta.scrollWidth - ta.clientWidth * 2), 'open: also at the end in vertical writing');
    setVert(false); await openFromFile(new File([''], 'empty.md'), null); ok(S.text === '' && ta.selectionStart === 0, 'open: an empty file is fine');
  }
  {   // 縦書き・横書きを切り替えても、読み込み直しても、見ていた場所が保たれる
    const long = Array.from({ length: 300 }, (_, i) => `第${i + 1}段落。` + '本文がここに続きます。'.repeat(1 + i % 7)).join('\n');
    loadDoc({ text: long, comments: [], versions: [] }, 'keep.md', null); setView('edit');
    setVert(true); ok(ta.scrollLeft === 0, 'keep: at the very start, switching stays at the start');
    setVert(false); ok(ta.scrollTop === 0, 'keep: and back');
    ta.scrollTop = 6000; const p0 = topPos().p;
    setVert(true); const p1 = topPos().p;
    ok(p0 > 1000 && Math.abs(p1 - p0) <= 20 && ta.scrollLeft < -500, `keep: horizontal → vertical shows the same place (${p0} → ${p1})`);
    setVert(false); const p2 = topPos().p;
    ok(Math.abs(p2 - p0) <= 45, `keep: and back again (${p2})`);
    setVert(false); ok(topPos().p === p2, 'keep: choosing the same direction again does not move anything');
    setSplit(true); ta.scrollTop = 3000; ref.scrollTop = 9000; const r0 = refAnchor().idx;
    setVert(true); ok(Math.abs(refAnchor().idx - r0) <= 1 && isVert(), 'keep: the reference pane keeps its own place too');
    setVert(false); setSplit(false);
    // 字の大きさ・書体・分割・欄の開閉でも、見ていた場所を保つ
    const near = (p, q) => Math.abs(p - q) <= 45, fsWas = pref('fsH') || '';
    ta.scrollTop = 6000; const f0 = topPos().p;
    stepFs(1); stepFs(1); stepFs(1); const f1 = topPos().p, y1 = ta.scrollTop;
    ok(y1 !== 6000 && near(f1, f0), `hold: a bigger font keeps the place (${f0} → ${f1})`);
    stepFs(-1); stepFs(-1); stepFs(-1); ok(topPos().p === f0, 'hold: stepping back lands on the very same line: ' + topPos().p);
    pref('fsH', fsWas); fitVert();
    ta.scrollTop = 6000; setSplit(true); const s1 = topPos().p;
    ok(near(s1, f0) && Math.abs(refAnchor().idx - S.text.slice(0, s1).split('\n').length + 1) <= 1, `hold: split view opens on the same place, both panes (${s1})`);
    setSplit(false); ok(near(topPos().p, f0), 'hold: and closes on it: ' + topPos().p);
    const sideWas = !document.body.classList.contains('noside');
    ta.scrollTop = 6000; setSide(!sideWas); ok(near(topPos().p, f0), 'hold: folding the side panel keeps the place: ' + topPos().p);
    setSide(sideWas); ok(near(topPos().p, f0), 'hold: and opening it');
    ta.scrollTop = 6000; setFont('gothic'); ok(near(topPos().p, f0), 'hold: the other typeface keeps the place'); setFont('');
    {   // 参照側の組み方：原文／仕上がり
      const was = S.text, pOf = p => S.text.slice(0, p).split('\n').length - 1;
      S.text = '｜東京《とうきょう》の空。\n' + 'あ'.repeat(20) + '。\n' + was; ta.value = S.text; renderAll();
      setSplit(true); ok(!refFin && !ref.querySelector('ruby') && ref.textContent.includes('《'), 'ref: the source view shows the ruby notation as written');
      ta.scrollTop = 3000; setRefFin(true);
      ok(ref.querySelector('ruby') && !ref.textContent.includes('《') && pref('refFin') === '1' && $('#rFin').getAttribute('aria-pressed') === 'true' && rf.divs.length === S.text.split('\n').length, 'ref: the finished view sets the ruby');
      ref.scrollTop = 9000; const a0 = refAnchor().idx; $('#rRaw').click();
      ok(a0 > 10 && Math.abs(refAnchor().idx - a0) <= 1 && !ref.querySelector('ruby'), `ref: back to the source view, same place (${a0} → ${refAnchor().idx})`);
      $('#rFin').click(); ok(Math.abs(refAnchor().idx - a0) <= 1, 'ref: and to the finished view again');
      ta.value = S.text = S.text.replace('の空。', '｜夜空《よぞら》。'); renderRef(); ok(rf.divs[0].querySelectorAll('ruby').length === 2 && Math.abs(refAnchor().idx - a0) <= 1, 'ref: typing keeps the finished view up to date');
      const ti = pOf(topPos().p), ri = refAnchor().idx; $('#refSwap').click();
      ok(ti !== ri && Math.abs(refAnchor().idx - ti) <= 1 && Math.abs(pOf(topPos().p) - ri) <= 1, `ref: swapping goes by paragraph (${ti}/${ri} → ${pOf(topPos().p)}/${refAnchor().idx})`);
      const b0 = refAnchor().idx; setVert(true);
      ok(ref.querySelectorAll('.gl').length === genko(S.text) && rf.divs[1].children.length === 1 && rf.divs[1].textContent.length === 21 && Math.abs(refAnchor().idx - b0) <= 1,
        `ref: vertical finished view breaks lines as the preview does, and hangs the full stop (${b0} → ${refAnchor().idx})`);
      setSplit(false); ta.scrollLeft = -4000; const c0 = pOf(topPos().p); setSplit(true);
      ok(Math.abs(refAnchor().idx - c0) <= 1, `ref: opens on the paragraph being written (${c0} → ${refAnchor().idx})`);
      setRefFin(false); ok(!ref.querySelector('.gl') && Math.abs(refAnchor().idx - c0) <= 1, 'ref: vertical, back to the source view');
      setVert(false); setSplit(false); ta.value = S.text = was; renderAll(); ta.scrollTop = 6000;
    }
    setVert(true); const v0 = topPos().p; stepFs(-1); stepFs(-1); ok(Math.abs(topPos().p - v0) <= 20, `hold: font size in vertical writing (${v0} → ${topPos().p})`); stepFs(0); setVert(false);
    setView('prev'); $('#pv').scrollTop = 5000; const h0 = pvTop(); stepFs(1); stepFs(1); ok(Math.abs(pvTop() - h0) <= 1, `hold: preview keeps its paragraph (${h0} → ${pvTop()})`); pref('fsH', fsWas); fitVert(); setView('edit');
    setView('prev'); $('#pv').scrollTop = 5000; const q0 = pvTop();
    setVert(true); const q1 = pvTop();
    ok(q0 > 20 && Math.abs(q1 - q0) <= 1, `keep: preview stays on the same paragraph (${q0} → ${q1})`);
    setVert(false); ok(Math.abs(pvTop() - q0) <= 1, 'keep: preview, and back');
    addVersion('v'); S.text = long.replace(/第(\d+)0段落/g, '第$10の段落'); ta.value = S.text; S.dOnly = false; S.dFrom = latest().id; S.dTo = 'cur'; setView('diff');
    const body = $('#diffBody'); body.scrollTop = 4000; const d0 = firstSeen(body, body.children, EDGE);
    setVert(true); const d1 = firstSeen(body, body.children, EDGE);
    ok(d0 > 10 && Math.abs(d1 - d0) <= 1, `keep: diff stays on the same row (${d0} → ${d1})`);
    setVert(false); S.dOnly = true; $('#dOnly').checked = true; setView('edit');
    // 冒頭・末尾へ
    $('#bEnd').click(); ok(ta.selectionStart === S.text.length && ta.scrollTop >= ta.scrollHeight - ta.clientHeight - 1, 'jump: to the end');
    $('#bTop').click(); ok(ta.selectionStart === 0 && ta.scrollTop === 0, 'jump: to the start');
    setVert(true); $('#bEnd').click(); ok(ta.scrollLeft <= -(ta.scrollWidth - ta.clientWidth) + 1, 'jump: to the end in vertical writing');
    $('#bTop').click(); ok(ta.scrollLeft === 0, 'jump: to the start in vertical writing'); setVert(false);
    setView('prev'); $('#bEnd').click(); ok($('#pv').scrollTop > 1000, 'jump: works in the preview too'); $('#bTop').click(); ok($('#pv').scrollTop === 0, 'jump: preview back to the start'); setView('edit');
    // 画面を読み込み直したときは、同じファイルなら見ていた場所へ。別のファイルなら末尾へ
    await openFromFile(new File([long], 'keep.md'), null); ta.scrollTop = 6000; ta.setSelectionRange(777, 777);
    sessionStorage.removeItem(SEEN); saveSeen(); const saved = JSON.parse(sessionStorage.getItem(SEEN));
    ok(saved && saved.name === 'keep.md' && saved.caret === 777 && saved.an.p === topPos().p, 'seen: the place is noted when leaving the page');
    seen = saved; await openFromFile(new File([long], 'keep.md'), null);
    ok(ta.selectionStart === 777 && Math.abs(ta.scrollTop - 6000) <= 2 && seen === null, 'seen: the same file comes back where it was: ' + ta.scrollTop);
    await openFromFile(new File([long], 'keep.md'), null); ok(ta.selectionStart === long.length, 'seen: opening it afresh goes to the end');
    seen = saved; await openFromFile(new File([long], 'other.md'), null); ok(ta.selectionStart === long.length, 'seen: another file goes to the end');
    await openFromFile(new File([long], 'keep.md'), null); setSplit(true); ta.scrollTop = 3000; ref.scrollTop = 9000; const ri = refAnchor().idx;
    saveSeen(); const saved2 = JSON.parse(sessionStorage.getItem(SEEN)); setSplit(false);
    seen = saved2; await openFromFile(new File([long], 'keep.md'), null); await new Promise(r => setTimeout(r, 30));
    ok(S.split && Math.abs(ta.scrollTop - 3000) <= 2 && Math.abs(refAnchor().idx - ri) <= 1, `seen: split view and the reference pane come back too (${ta.scrollTop}, ${refAnchor() && refAnchor().idx} / ${ri})`);
    setSplit(false);
    sessionStorage.removeItem(SEEN); S.dirty = false;
  }
  {   // 右の欄のタブ：欄との対応づけと、←→ での切り替え
    setSide(true); setTab('c'); $('#tC').focus();
    const key = k => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    ok($('#tC').getAttribute('aria-controls') === 'pC' && $('#pV').getAttribute('role') === 'tabpanel' && $('#tC').tabIndex === 0 && $('#tV').tabIndex === -1, 'tabs: each tab names its panel, and only the chosen one is a tab stop');
    key('ArrowRight'); ok(S.tab === 'v' && document.activeElement === $('#tV') && $('#tV').tabIndex === 0 && $('#tC').tabIndex === -1 && $('#pV').classList.contains('show'), 'tabs: → moves to the other tab');
    key('Home'); ok(S.tab === 'c' && document.activeElement === $('#tC'), 'tabs: Home goes to the first');
    ok(['header', 'footer', '#editPane', 'aside'].every(q => !$(q).inert), 'veil: nothing is shut off on a PC');
    const cs = getComputedStyle(document.documentElement), lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
    const ratio = (a, b) => { const x = lum(cs.getPropertyValue(a).trim()), y = lum(cs.getPropertyValue(b).trim()); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    ok(ratio('--edge', '--surface') >= 3 && ratio('--edge', '--paper') >= 3 && getComputedStyle($('#vLabel')).borderTopColor === getComputedStyle($('#cFilter')).borderTopColor, `color: field borders stand out from the ground (${ratio('--edge', '--surface').toFixed(2)} / ${ratio('--edge', '--paper').toFixed(2)})`);
    ta.focus();
  }
  ok(backdrop.inert, "find: the hidden copy of the text is kept out of the browser's find-in-page");
  // タッチ用の表示は、PC（マウス操作）では一切出ない
  ok(!narrow.matches && !coarse.matches && ['#bMenu', '#mBar', '#menu'].every(q => getComputedStyle($(q)).display === 'none') && !$('#menuBody').children.length
    && $('#fname').parentNode.tagName === 'HEADER' && $('#bDemo').parentNode.tagName === 'FOOTER' && getComputedStyle(sbar).display === 'none' && keyb() === 0 && ftypes().types === FTYPES, 'touch: nothing of the phone layout shows on a PC');
  pref('vert', '');
  bkClear();
  clearTimeout(touch.t); clearTimeout(laterT); S.dirty = false;
  log.unshift(fail ? `FAILED: ${fail}` : 'ALL PASSED');
  document.body.innerHTML = '<pre id="selftest">' + esc(log.join('\n')) + '</pre>';
}

/* スマートフォンの表示のテスト。タッチ操作で狭い画面（narrow）のときに #mtest で実行する */
function mobileTest() {
  const log = []; let fail = 0;
  const ok = (c, name) => { if (!c) fail++; log.push((c ? 'ok  ' : 'NG  ') + name); };
  const noside = () => document.body.classList.contains('noside'), shown = q => getComputedStyle($(q)).display !== 'none';
  ok(narrow.matches && coarse.matches, 'm: running as a phone');
  ok(noside() && !shown('aside') && shown('#bMenu') && shown('#mBar') && !shown('#menu') && !shown('#bSnap') && !shown('#bRuby'), 'm: starts with the panel folded, with the two bars');
  ok(['#fname', '#saveState', '#bNew', '#bOpen', '#bSaveAs', '#bSplit', '#fsBox', '#bDemo', '#bVert', '#bMin', '#bTop', '#bEnd'].every(q => $('#menuBody').contains($(q))), 'm: the occasional controls are in the menu');
  loadDemo();
  ok($('main').clientWidth === innerWidth && $('#editPane').clientWidth === innerWidth && document.documentElement.scrollWidth <= innerWidth, 'm: the manuscript uses the full width, nothing overflows sideways');
  $('#bMenu').click(); ok(shown('#menu') && $('#bMenu').getAttribute('aria-expanded') === 'true', 'm: menu opens');
  $('#bVert').click(); ok(shown('#menu') && isVert(), 'm: a display setting keeps the menu open');
  $('#bHorz').click(); $('#bSplit').click(); ok(!shown('#menu') && S.split, 'm: an action closes the menu');
  $('#bSplit').click(); setMenu(true); document.body.click(); ok(!shown('#menu'), 'm: tapping outside closes the menu');
  // コメント：選択 → ＋コメント → 欄が開く → 追加 → 畳み直す
  const q = '前の版に戻す', at = S.text.indexOf(q); ta.focus(); ta.setSelectionRange(at, at + 2);
  const n = S.comments.length; $('#tCm').click();
  ok(!noside() && shown('aside') && S.composer && document.activeElement === $('#ctext'), 'm: +comment opens the panel on the composer');
  $('#ctext').value = 'スマホから'; $('#cOk').click();
  ok(S.comments.length === n + 1 && noside() && document.body.classList.contains('dirty') && getComputedStyle($('#bSave'), '::before').content.includes('●'), 'm: after adding, the panel folds back and Save shows the unsaved mark');
  // 一覧から箇所へ：欄を畳み、キーボードを出さない（原稿にカーソルを移さない）
  $('#tList').click(); ok(!noside(), 'm: the list opens from the bottom bar');
  document.activeElement.blur(); $('#cList .card.cm .q').click();
  ok(noside() && document.activeElement !== ta && S.active, 'm: tapping a comment shows its place without raising the keyboard');
  $('#tSnap').click(); ok(!noside() && document.activeElement === $('#vLabel'), 'm: record goes to the memo field');
  const nv = S.versions.length; snapshot(); ok(S.versions.length === nv + 1 && noside(), 'm: recorded, panel folded');
  $('#tList').click(); $('#vList [data-act=cmp]').click(); ok(noside() && S.view === 'diff', 'm: comparing from the version list shows the diff');
  ok([...document.querySelectorAll('header button, #mBar button, .dbar button, .dbar select')].filter(b => b.offsetHeight).every(b => b.offsetHeight >= 40), 'm: controls are large enough to tap');
  setView('edit');
  // 自前のスクロールバー：位置を示し、つかんで動かせる
  loadDoc({ text: Array.from({ length: 300 }, (_, i) => `第${i + 1}段落。`).join('\n'), comments: [], versions: [] }, 'long.md', null);
  const drag = d => { const r = sbar.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, ev = (t, dx, dy) => sbar.dispatchEvent(new PointerEvent(t, { clientX: x + dx, clientY: y + dy, bubbles: true }));
    ev('pointerdown', 0, 0); ev('pointermove', isVert() ? -d : 0, isVert() ? 0 : d); ev('pointerup', 0, 0); };
  const r0 = sbar.getBoundingClientRect(), box = ta.getBoundingClientRect();
  ok(!sbar.hidden && shown('#sbar') && Math.abs(r0.top - box.top) < 2 && Math.abs(r0.right - box.right) < 2 && r0.height >= 48, 'm: a scrollbar shows at the top of a long text');
  drag(100); const t1 = ta.scrollTop;
  ok(t1 > 500 && Math.abs(sbar.getBoundingClientRect().top - r0.top - 100) < 3, 'm: dragging it moves the text, and it follows: ' + t1);
  setMenu(true); $('#bTop').click(); ok(ta.scrollTop === 0 && !shown('#menu'), 'm: "to the start" in the menu jumps and closes the menu'); drawBar();
  drag(5000); ok(ta.scrollTop >= ta.scrollHeight - ta.clientHeight - 1 && Math.abs(sbar.getBoundingClientRect().bottom - box.bottom) < 3, 'm: it reaches the end');
  ta.scrollTop = 0; drawBar(); ok(Math.abs(sbar.getBoundingClientRect().height - Math.min(72, ta.clientHeight / 2)) < 1, 'm: however long the text, the bar keeps a minimum length');
  {   // 分割表示：参照側にも自前のバーが出て、つかむと参照側だけが動く
    setSplit(true);
    const rr = rbar.getBoundingClientRect(), rb = ref.getBoundingClientRect(), t0 = ta.scrollTop;
    ok(!rbar.hidden && shown('#rbar') && Math.abs(rr.right - rb.right) < 2 && rr.top >= rb.top - 2 && rr.bottom <= rb.bottom + 2 && !sbar.hidden && sbar.getBoundingClientRect().top >= rb.bottom - 2, 'm: split view shows a bar on the reference side too');
    const ev = (t, dy) => rbar.dispatchEvent(new PointerEvent(t, { clientX: rr.left + 5, clientY: rr.top + 5 + dy, bubbles: true }));
    const r1 = ref.scrollTop; ev('pointerdown', 0); ev('pointermove', 30); ev('pointerup', 0);
    ok(ref.scrollTop > r1 + 100 && ta.scrollTop === t0 && Math.abs(rbar.getBoundingClientRect().top - rr.top - 30) < 3, 'm: dragging it moves only the reference side: ' + (ref.scrollTop - r1));
    setSplit(false); ok(rbar.hidden, 'm: the reference bar goes away with the split');
  }
  setVert(true); ta.scrollLeft = 0; drawBar();
  const rv = sbar.getBoundingClientRect(), bv = ta.getBoundingClientRect();
  ok(sbar.classList.contains('v') && Math.abs(rv.right - bv.right) < 2 && Math.abs(rv.bottom - bv.bottom) < 2, 'm: in vertical writing it lies along the bottom, starting at the right');
  ok(getComputedStyle(document.documentElement).getPropertyValue('--sb').trim() === '0px' && Math.floor((ta.clientHeight - 48) / parseFloat(getComputedStyle(ta).fontSize)) === 20, 'm: a vertical line holds exactly 20 characters (no room kept for a scrollbar that is not there)');
  drag(60); ok(ta.scrollLeft < -200, 'm: dragging left moves on through the text: ' + ta.scrollLeft);
  setVert(false); setView('diff'); drawBar(); setView('edit');
  loadDoc({ text: '短い', comments: [], versions: [] }, 's.md', null); ta.style.paddingBottom = '0'; drawBar(); ok(sbar.hidden, 'm: no bar when everything fits'); ta.style.paddingBottom = '';
  {   // メニューや欄が画面を覆っているあいだは、後ろを操作と読み上げの対象から外し、フォーカスを中へ移す
    const back = ['header', 'footer', '#editPane', '#diffPane'], shut = () => back.every(q => $(q).inert), free = () => back.every(q => !$(q).inert);
    setView('edit'); setSide(false); setMenu(false); ok(free() && !$('aside').inert, 'veil: nothing is shut off while writing');
    $('#bMenu').focus(); $('#bMenu').click();
    ok(shut() && $('aside').inert && !$('#menu').inert && document.activeElement === $('#menu') && $('#menu').getAttribute('role') === 'dialog', 'veil: the menu takes the focus and shuts off what is behind it');
    $('#menuNo').focus(); $('#menuNo').click(); ok(free() && document.activeElement === $('#bMenu'), 'veil: closing the menu gives the focus back to its button');
    $('#tList').click(); ok(shut() && !$('aside').inert && $('aside').contains(document.activeElement), 'veil: the comment sheet takes the focus too');
    $('#sideClose').click(); ok(free() && document.activeElement === $('#tList'), 'veil: and gives it back');
    loadDoc({ text: "コメントを付ける文。", comments: [], versions: [] }, "s.md", null); ta.setSelectionRange(0, 4); $('#tCm').click(); ok(document.activeElement === $('#ctext') && shut(), 'veil: adding a comment still lands in the comment field'); closeComposer(); setSide(false);
    ok(parseFloat(getComputedStyle(sbar, '::after').opacity) === 1, 'color: the touch scrollbar is drawn at full strength');
  }
  pref('vert', '');
  bkClear(); clearTimeout(touch.t); S.dirty = false;
  log.unshift(fail ? `FAILED: ${fail}` : 'ALL PASSED');
  document.body.innerHTML = '<pre id="selftest">' + esc(log.join('\n')) + '</pre>';
}

/* #selftest … テストを実行（#mtest はスマートフォンの表示のテスト）
   #shot-… … サンプル文書を開いて画面を確認する（vert 縦書き / split 分割 / prev プレビュー / diff 差分 / side 並べて / ver 版の一覧 / ext 外部更新の案内 / noside 右の欄を畳む） */
{
  const h = location.hash;
  if (h.includes('selftest')) selfTest();
  else if (h.includes('mtest')) mobileTest();
  else {
    if (h.includes('vert')) setVert(true);
    loadDemo();
    if (h.includes('side')) setMode('side');
    if (h.includes('diff')) setView('diff');
    if (h.includes('prev')) setView('prev');
    if (h.includes('split')) setSplit(true);
    if (h.includes('fin')) setRefFin(true);
    if (/ver(?!t)/.test(h)) setTab('v');
    if (h.includes('noside')) setSide(false);
    if (h.includes('open')) setSide(true);
    if (h.includes('menu')) setMenu(true);
    if (h.includes('ext')) setExt({ doc: { text: S.text.replace('文字単位', '一字単位') }, stamp: '' });
    S.dirty = false; clearTimeout(touch.t); renderHead();
  }
}
