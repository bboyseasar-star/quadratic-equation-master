/* ===== 採点（DOM に触らない。回帰テストが node から呼ぶ。部品 NyushiCore を使う） ===== */
var QUADRATIC_GRADE_OPTS = { lhs: ['x'] };
var QUADRATIC_PM_TAGS = ['eq3.sqrt', 'eq3.formula_radical'];
// 「x=3 または x=-2」の「または」を区切りの「,」に読みかえる
function normalizeQuadraticRaw(raw) {
  return String(raw == null ? '' : raw)
    .replace(/\\(?:text|textrm|mathrm|operatorname)\{\s*(?:または|or)\s*\}/g, ',')
    .replace(/または/g, ',');
}
// 生徒の答えを安全に描き直した LaTeX（生の入力は MathJax へ渡さない）。読めないときは null
function quadraticStudentLatex(raw) {
  try {
    // 表示のためだけに、全角を半角に、空白のコマンドを除いてから描き直す（採点には使わない）
    const s = String(raw || '').normalize('NFKC').replace(/[−－ー]/g, '-').replace(/\\[,:;! ]|~/g, '').replace(/\s+/g, '');
    const pieces = [];
    let depth = 0, cur = '';
    for (const ch of s) {
      if (ch === '{' || ch === '(') depth++;
      if (ch === '}' || ch === ')') depth--;
      if (depth === 0 && /[,、，]/.test(ch)) { pieces.push(cur); cur = ''; } else cur += ch;
    }
    pieces.push(cur);
    const out = pieces.map(pc => {
      let t = pc.trim().replace(/^x\s*=\s*/, '').replace(/\s*=\s*x$/, '');
      // ± は部品の parse では読めないので、目印の文字 w に置きかえて描き直し、あとで ± に戻す
      if (/w/.test(t.replace(/\\[a-zA-Z]+/g, ''))) return null;
      t = t.replace(/\\pm|±/g, 'w');
      const tex = NyushiCore.toLatex(NyushiCore.parse(t).ast);
      return tex.replace(/w/g, '\\pm ');
    });
    if (out.some(x => x == null || x === '')) return null;
    return 'x=' + out.join(',\\;');
  } catch (_) { return null; }
}
// ===== 共通の小さな部品（linear-equation-master の手本と同じ） =====
// 入力欄の「決定」を、実キーの Enter（GraderCore.setupMathField の onEnter）と、仮想キーボードの ↵（MathLive の change）の
// 両方で受ける。change は欄からフォーカスが外れたときにも出るので、欄にフォーカスがあるときだけ受ける。
// 同じ操作で両方が来ても、400ms 以内の2回目は無視して二重採点を防ぐ。欄ごとに1回だけ。
function bindMathFieldSubmit(mf, onSubmit) {
  if (!mf || mf.dataset.submitBound) return; mf.dataset.submitBound = '1';
  let last = 0; const fire = () => { const now = Date.now(); if (now - last < 400) return; last = now; onSubmit(); };
  if (window.GraderCore) window.GraderCore.setupMathField(mf, { onEnter: event => { if (!event.repeat) fire(); } });
  mf.addEventListener('change', () => { const focused = typeof mf.hasFocus === 'function' ? mf.hasFocus() : document.activeElement === mf; if (focused) fire(); });
}
// 仮想キーボードが出ている間は、<html> に vk-open を付けて高さ固定をゆるめ（CSS 側）、
// getTargets() が返す要素（入力欄・判定・決定ボタン）がキーボードの上に見えるようにスクロールする。閉じたら先頭へ戻す。
function followVirtualKeyboard(getTargets) {
  const vk = window.mathVirtualKeyboard; if (!vk || followVirtualKeyboard.bound) return; followVirtualKeyboard.bound = true;
  followVirtualKeyboard.getTargets = getTargets;
  const update = () => {
    const h = Math.round((vk.boundingRect && vk.boundingRect.height) || 0), open = vk.visible !== false && h > 0, root = document.documentElement;
    const was = root.classList.contains('vk-open'); root.classList.toggle('vk-open', open); root.style.setProperty('--vk-height', `${open ? h : 0}px`);
    if (!open) { if (was) window.scrollTo(0, 0); return; }
    requestAnimationFrame(() => {
      // 隠れている要素（位置が 0,0 で大きさの無いもの）は位置合わせの対象から外す
      const els = (followVirtualKeyboard.getTargets() || []).filter(e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 || r.height > 0 || r.top !== 0 || r.left !== 0; }); if (!els.length) return;
      const rects = els.map(e => e.getBoundingClientRect()), top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
      const visibleBottom = window.innerHeight - h - 8; let dy = 0;
      if (bottom > visibleBottom) dy = bottom - visibleBottom; if (top - dy < 8) dy = top - 8;
      if (dy) window.scrollBy(0, dy);
    });
  };
  vk.addEventListener('geometrychange', update); window.addEventListener('resize', update);
  // 開いた・閉じた直後は大きさがまだ決まっていないことがあるので、少し待って測り直す
  vk.addEventListener('virtual-keyboard-toggle', () => { update(); setTimeout(update, 120); setTimeout(update, 360); });
  followVirtualKeyboard.update = update;
}

/* ----------------------------------------------------------
 * IME の √ 対策（exam-calculation-master と同じ処理。このアプリ用に ±・全角コンマ・読点・ｘ＝ も扱う）
 * 全角のまま「２るーと３」を変換して「２√３」を1回で確定すると、MathLive は欄を \sqrt{２\surd３} に壊す。
 * 確定した文字列に √ が含まれ2文字以上のときだけ、既定の処理を止めて半角の LaTeX（2\sqrt{3}）を入れ直す。
 * √ を含まない確定には一切手を出さない。読めない文字があれば何もしない。
 * ---------------------------------------------------------- */
const IME_SUPERSCRIPT = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
/** 「±２√３」→「\pm 2\sqrt{3}」。√ の直後の数（小数可）・文字1つ・(...) だけを根号の中にする。読めない文字があれば null。 */
function imeSqrtToLatex(text) {
  let s = String(text).replace(/[⁰¹²³⁴-⁹]+/g, m => `^{${[...m].map(c => IME_SUPERSCRIPT[c]).join('')}}`);
  s = s.normalize('NFKC').replace(/[−‐‑‒–—―ー]/g, '-').replace(/[、，]/g, ',').replace(/\s+/g, '').replace(/[×✕]/g, '\\times ').replace(/[・･]/g, '\\cdot ').replace(/±/g, '\\pm ');
  s = s.replace(/√(\(([^()]*)\)|\d+(?:\.\d+)?|[A-Za-z])?/g, (_, all, inner) =>
    `\\sqrt{${all === undefined ? '#?' : (inner !== undefined ? inner : all)}}`);
  return /^(?:[0-9A-Za-z.,+\-*/()=^{}#?]|\\sqrt|\\times |\\cdot |\\pm )*$/.test(s) ? s : null;
}
function installSqrtImeFix(field) {
  if (!field || field.__sqrtImeFix) return;
  field.__sqrtImeFix = true;
  let replaying = false;
  field.addEventListener('compositionend', event => {
    if (replaying) return;
    const text = event.data;
    if (typeof text !== 'string' || text.length < 2 || !text.includes('√')) return;
    const latex = imeSqrtToLatex(text);
    if (latex === null) return;
    event.stopImmediatePropagation();          // MathLive の既定の挿入（\sqrt{２\surd３} になる）を止める
    event.preventDefault();
    // MathLive の「変換中」の状態は終わらせる（止めたままだと、その後のキー入力を受け付けなくなる）
    const sink = event.composedPath()[0];
    replaying = true;
    try {
      if (sink && sink.dispatchEvent) {
        if ('textContent' in sink) sink.textContent = '';
        sink.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: '' }));
      }
    } catch (_) { /* 続行 */ } finally { replaying = false; }
    // 空の枠（√ だけで確定した）があるときは、カーソルを枠の中に置く
    const mode = latex.includes('#?') ? 'placeholder' : 'after';
    try { field.insert(latex, { selectionMode: mode, focus: true }); }
    catch (_) { try { field.executeCommand(['insert', latex, { selectionMode: mode, focus: true }]); } catch (_) { /* 続行 */ } }
  }, true);
}

// 最上位（かっこ・分数・根号の外）に空白（\: など）があり、その直後が符号で、符号の直後に空白が無い形か
// 例 2\:-2、\frac52\:-1。1\:-\:\sqrt3 のように符号の両側に空白がある形は式として読む（false）
function hasSpacedSign(raw) {
  const s = String(raw || '');
  const SPACE = /^(?:\\[:, ;!]|\\ |~|\s)/;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '(' || ch === '[') { depth++; continue; }
    if (ch === '}' || ch === ')' || ch === ']') { depth--; continue; }
    if (depth !== 0) continue;
    const m = s.slice(i).match(SPACE);
    if (!m) continue;
    let j = i + m[0].length;
    while (true) { const m2 = s.slice(j).match(SPACE); if (!m2) break; j += m2[0].length; }
    // 区切り（,）・= のすぐあとや先頭の空白は、解の区切りではないので見ない（x=-4,\;-1 は○）
    const prev = s.slice(0, i).trimEnd().slice(-1);
    if ((s[j] === '-' || s[j] === '+') && prev !== '' && !/[,、，=]/.test(prev)) {
      if (!SPACE.test(s.slice(j + 1))) return true;
    }
    i = j - 1;
  }
  return false;
}
// 最上位（かっこ・分数・根号の外）に、区切り（,）の直後でも符号の両側でもない空白があるか
// 例 3\:\frac12、\sqrt7\:\sqrt7。値が違うときだけ「解を空白で区切ったつもり」とみなして採点しない（2\:\sqrt3 は○のまま）
function hasLooseSpace(raw) {
  const s = String(raw || '');
  const SPACE = /^(?:\\[:, ;!]|\\ |~|\s)/;
  const isSignEnd = t => /(?:[+\-±]|\\pm|\\mp)$/.test(t);
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '(' || ch === '[') { depth++; continue; }
    if (ch === '}' || ch === ')' || ch === ']') { depth--; continue; }
    if (depth !== 0) continue;
    const m = s.slice(i).match(SPACE);
    if (!m) continue;
    let j = i + m[0].length;
    while (true) { const m2 = s.slice(j).match(SPACE); if (!m2) break; j += m2[0].length; }
    const before = s.slice(0, i).trimEnd(), after = s.slice(j);
    i = j - 1;
    if (before === '' || after === '') continue;
    if (/[,、，=]$/.test(before) || isSignEnd(before)) continue;
    if (/^(?:[+\-±,、，=]|\\pm|\\mp)/.test(after)) continue;
    return true;
  }
  return false;
}
// 1問の採点。q は questions.js の問題（answerList・subskillTag を使う）、raws は欄ごとの入力
function gradeAnswer(q, raws) {
  const list = (Array.isArray(raws) ? raws : [raws]).map(normalizeQuadraticRaw).filter(x => !NyushiCore.isBlank(x));
  const raw = list.join(',');
  if (list.some(hasSpacedSign)) return { status: 'unreadable', kind: 'incomplete', reason: 'SPACED_SIGN', flags: [], message: '解と解のあいだは「,」で区切ろう。', code: 'INCOMPLETE', raw, studentLatex: null };
  const r = Object.assign({}, NyushiCore.gradeSet(raw, q.answerList, QUADRATIC_GRADE_OPTS));
  if (r.status === 'wrong' && list.some(hasLooseSpace)) return { status: 'unreadable', kind: 'incomplete', reason: 'SPACED_SOLUTIONS', flags: [], message: '解と解のあいだは「,」で区切ろう。', code: 'INCOMPLETE', raw, studentLatex: null };
  const pmTag = QUADRATIC_PM_TAGS.indexOf(q.subskillTag) >= 0;
  if (r.status === 'wrong' && r.reason === 'missing' && pmTag) {
    r.message = '2乗して同じ数になる数は、正と負の2つあるよ。± を落としていないかな。';
    r.code = 'EQ3-PLUSMINUS';
  } else if (r.status === 'wrong' && (r.reason === 'missing' || r.reason === 'extra' || r.reason === 'count')) {
    r.message = r.reason === 'missing' ? '解の書き漏らしがあるよ。解の個数を確かめよう。' : '解が多すぎるよ。解の個数を確かめよう。';
    r.code = 'EQ3-MISSING';
  } else if (r.status === 'notReduced') r.code = r.kind === 'unfinished' ? 'EQ3-SIMPLIFY' : 'NOTATION';
  else if (r.status === 'negDenominator') r.code = 'NEG_DENOMINATOR';
  else if (r.status === 'wrong') r.code = 'WRONG_VALUE';
  else r.code = r.status === 'correct' ? '' : 'INCOMPLETE';
  const twoSolutions = q.answerList.length >= 2 || q.answerList.some(a => /\\pm/.test(a));
  if (r.status === 'unreadable' && r.reason === 'SPACED_DIGITS' && twoSolutions) r.message = '解と解のあいだは「,」で区切ろう。';
  // 4. 分数の分子・分母のマイナスによる「符号を重ねた」書き方は、合う一言にする
  if (r.status === 'notReduced' && r.kind === 'notation' && (r.reason === 'DOUBLE_SIGN' || (r.flags || []).indexOf('DOUBLE_SIGN') >= 0) && /\\d?frac\s*\{\s*-|\\d?frac\s*\{[^{}]*\}\s*\{\s*-/.test(raw)) r.message = '書き方：マイナスは分子か分数の前に1つだけ書こう';
  // IME で欄が \sqrt{２\surd３} の形に壊れたとき（生の LaTeX は出さずに案内する）
  if (!NyushiCore.consumes(r) && /\\surd/.test(raw)) r.message = '√ の入り方がくずれました。欄を消して、√ はボタンで入れよう。';
  r.raw = raw;
  // 部品が studentLatex を返すときはそれを使い、無いときだけ自前で描き直す
  // 自前の描き直し（x= を1つだけ前に付ける）を先に使い、読めないときは部品の studentLatex に x= を付けて使う
  r.studentLatex = NyushiCore.consumes(r) ? (quadraticStudentLatex(raw) || (r.studentLatex ? (/^x=/.test(r.studentLatex) ? r.studentLatex : 'x=' + r.studentLatex) : null)) : null;
  return r;
}

(function () {
  'use strict';
  const Q = window.QuadraticQuestions, TOTAL_QUESTIONS = 10, PASS_THRESHOLD = 9;
  const KEYS = { course: `nyushi-daimon2:v2:course:${Q.COURSE_ID}`, history: `nyushi-daimon2:v2:history:${Q.COURSE_ID}` };
  const memory = new Map();
  const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return memory.get(k) || null; } }, set(k,v) { try { localStorage.setItem(k,v); } catch (_) { memory.set(k,v); } }, remove(k) { try { localStorage.removeItem(k); } catch (_) { memory.delete(k); } } };
  let state = { screen: 'HOME', sessionMode: 'normal', questions: [], index: 0, answers: [], round: 0 };
  const app = document.getElementById('app');
  function safeJSON(key, fallback) { try { const v = JSON.parse(store.get(key)); return v && v.schemaVersion === 2 ? v : fallback; } catch (_) { return fallback; } }
  function data() { return safeJSON(KEYS.course, { schemaVersion: 2, rngVersion: Q.RNG_VERSION, highest: 0, failed: [] }); }
  function history() { return safeJSON(KEYS.history, { schemaVersion: 2, items: [] }).items; }
  function saveCourse(patch) { store.set(KEYS.course, JSON.stringify({ ...data(), ...patch, schemaVersion: 2, rngVersion: Q.RNG_VERSION })); }
  function typeset() { return window.MathJax && MathJax.typesetPromise ? MathJax.typesetPromise([app]).catch(() => {}) : Promise.resolve(); }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  let handwriting;
  function setupHandwriting() {
    const canvas = document.createElement('canvas');
    canvas.id = 'handwriting-canvas';
    canvas.className = 'handwriting-canvas hidden';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    const ink = { canvas, ctx: canvas.getContext('2d'), mode: 'pen', pointerId: null, drawing: false, hasMarks: false, visible: false, active: false };
    const protectedTarget = target => Boolean(target.closest('button, math-field, input, textarea, select, a, [role="button"], label, .ML__keyboard, .ML__keyboard *, [class^="MLK__"], [class*=" MLK__"]'));
    const configure = () => { ink.ctx.lineCap = 'round'; ink.ctx.lineJoin = 'round'; ink.ctx.lineWidth = ink.mode === 'eraser' ? 23 : 3; ink.ctx.globalCompositeOperation = ink.mode === 'eraser' ? 'destination-out' : 'source-over'; };
    const resize = () => {
      if (!ink.visible) return;
      const old = document.createElement('canvas'), oldWidth = canvas.width, oldHeight = canvas.height;
      if (oldWidth && oldHeight) { old.width = oldWidth; old.height = oldHeight; old.getContext('2d').drawImage(canvas, 0, 0); }
      const ratio = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = Math.ceil(window.innerWidth * ratio); canvas.height = Math.ceil(window.innerHeight * ratio);
      canvas.style.width = `${window.innerWidth}px`; canvas.style.height = `${window.innerHeight}px`;
      ink.ctx.setTransform(1, 0, 0, 1, 0, 0);
      ink.ctx.globalCompositeOperation = 'source-over';
      if (oldWidth && oldHeight) ink.ctx.drawImage(old, 0, 0, oldWidth, oldHeight, 0, 0, canvas.width, canvas.height);
      ink.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      configure();
    };
    const endStroke = () => { ink.drawing = false; ink.pointerId = null; ink.ctx.beginPath(); };
    const draw = (event, dot = false) => {
      configure();
      const x = event.clientX, y = event.clientY;
      if (dot) { ink.ctx.beginPath(); ink.ctx.arc(x, y, ink.mode === 'eraser' ? 11.5 : 1.5, 0, Math.PI * 2); ink.ctx.fill(); }
      else { ink.ctx.lineTo(x, y); ink.ctx.stroke(); }
      ink.ctx.beginPath(); ink.ctx.moveTo(x, y); ink.hasMarks = true; updateHandwritingControls();
    };
    document.addEventListener('pointerdown', event => {
      if (!ink.visible || !ink.active || event.button > 0 || protectedTarget(event.target)) return;
      ink.drawing = true; ink.pointerId = event.pointerId; draw(event, true);
      if (event.cancelable) event.preventDefault();
    }, { capture: true, passive: false });
    document.addEventListener('pointermove', event => {
      if (!ink.drawing || event.pointerId !== ink.pointerId) return;
      if (protectedTarget(event.target)) { endStroke(); return; }
      draw(event);
      if (event.cancelable) event.preventDefault();
    }, { capture: true, passive: false });
    document.addEventListener('pointerup', event => { if (event.pointerId === ink.pointerId) endStroke(); }, true);
    document.addEventListener('pointercancel', event => { if (event.pointerId === ink.pointerId) endStroke(); }, true);
    window.addEventListener('resize', resize);
    handwriting = {
      setVisible(visible) { ink.visible = visible; canvas.classList.toggle('hidden', !visible); if (visible) resize(); else { ink.active = false; this.clear(); } },
      toggle(mode) { ink.active = !(ink.active && ink.mode === mode); ink.mode = mode; configure(); updateHandwritingControls(); },
      deactivate() { ink.active = false; updateHandwritingControls(); },
      clear() { ink.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); ink.hasMarks = false; endStroke(); updateHandwritingControls(); },
      get mode() { return ink.mode; }, get active() { return ink.active; }, get hasMarks() { return ink.hasMarks; }
    };
  }
  function updateHandwritingControls() {
    if (!handwriting) return;
    const pen = document.getElementById('handwriting-pen'), eraser = document.getElementById('handwriting-eraser'), clear = document.getElementById('handwriting-clear');
    if (!pen || !eraser || !clear) return;
    pen.setAttribute('aria-pressed', String(handwriting.active && handwriting.mode === 'pen'));
    eraser.setAttribute('aria-pressed', String(handwriting.active && handwriting.mode === 'eraser'));
    clear.disabled = !handwriting.hasMarks;
  }
  function bindHandwritingControls() {
    handwriting.setVisible(true);
    handwriting.clear();
    handwriting.deactivate();
    document.getElementById('handwriting-pen').onclick = () => handwriting.toggle('pen');
    document.getElementById('handwriting-eraser').onclick = () => handwriting.toggle('eraser');
    document.getElementById('handwriting-clear').onclick = () => handwriting.clear();
    updateHandwritingControls();
  }
  function renderHome() { state.screen = 'HOME'; const list = history(); app.innerHTML = `<section class="home"><div class="home-start"><div><h1><span class="emoji-icon">👹</span> 高校入試対策シリーズ<br>～大問2・二次方程式～</h1><button class="primary" id="start">▶ スタート！</button><a class="legal-link" href="legal.html">このアプリについて</a></div></div><aside class="history-card"><h2>学習の履歴</h2><div class="history-list">${list.length ? list.map(x => `<div class="history-item"><time>${esc(x.when)}</time><strong>${x.status === 'clear' ? 'クリア' : x.status === 'interrupted' ? '中断' : '挑戦中'}　${x.score} / ${TOTAL_QUESTIONS}</strong></div>`).join('') : '<p class="empty">まだ記録はありません。</p>'}</div><div class="history-actions"><button class="danger" id="erase">この端末の記録を消す</button></div></aside></section>`; document.getElementById('start').onclick = startNormal; document.getElementById('erase').onclick = () => { if (confirm('このアプリの記録だけを消します。よろしいですか？')) { store.remove(KEYS.course); store.remove(KEYS.history); renderHome(); } }; }
  function startNormal() { const seed = (Date.now() >>> 0); state = { screen: 'QUESTION', sessionMode: 'normal', questions: Q.buildSession(seed), index: 0, answers: [], round: 0 }; renderQuestion(); }
  function mathText(latex) { return `\\(${latex}\\)`; }
  // 生徒の答えの表示（描き直した LaTeX があれば数式で、無ければ MathJax にかけない文字で）
  function studentAnswerHtml(entry) {
    if (!entry.raw) return mathText('\\text{未入力}');
    if (entry.studentLatex) return mathText(entry.studentLatex);
    return `<span class="mathjax_ignore tex2jax_ignore raw-answer">${esc(entry.raw)}</span>`;
  }
  function feedbackView(r) {
    if (r.status === 'correct') return { cls: 'is-correct', icon: '○', title: '○ 正解' };
    if (r.status === 'negDenominator') return { cls: 'is-partial', icon: '△', title: '△ 書き直そう', note: 'この答えは正解には数えません。' };
    if (r.status === 'notReduced' && r.kind === 'unfinished') return { cls: 'is-unfinished', icon: '×', title: '× 不正解（あと一歩）' };
    if (r.status === 'notReduced') return { cls: 'is-notation', icon: '×', title: '× 不正解（書き方）' };
    return { cls: 'bad is-wrong', icon: '×', title: '× 不正解' };
  }
  // 結果一覧の印（×は あと一歩／書き方／値の誤り を分ける）
  function markOf(r) {
    if (r.status === 'correct') return '○';
    if (r.status === 'negDenominator') return '△';
    if (r.status === 'notReduced') return r.kind === 'unfinished' ? '×（あと一歩）' : '×（書き方）';
    return '×';
  }
  const NEXT_GUARD_MS = 500;
  let lockedAt = 0;
  // 「次へ」（ボタン・ロック中の Enter・↵）。採点・ギブアップから 500ms は受け付けない（Enter の続きで飛ばさないため）
  function goNext() {
    if (Date.now() - lockedAt < NEXT_GUARD_MS) return;
    if (!document.getElementById('next')) return;
    next();
  }
  // 採点後・ギブアップ後：欄は read-only（disabled にするとフォーカスが BODY に落ちて Enter で進めない）にして「次へ」へフォーカス
  function lockFields() {
    lockedAt = Date.now();
    document.querySelectorAll('[data-answer-field]').forEach(field => {
      field.dataset.locked = '1';
      try { field.readOnly = true; } catch (_) {}
      field.setAttribute('read-only', '');
    });
  }
  function focusNext() {
    const nextButton = document.getElementById('next');
    if (!nextButton) return;
    nextButton.onclick = goNext;
    const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-answer-field]');
    if (!(window.mathVirtualKeyboard && mathVirtualKeyboard.visible) || !typing) nextButton.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.repeat || state.screen !== 'QUESTION') return;
    const field = document.querySelector('[data-answer-field]');
    if (!field || !field.dataset.locked) return;
    if (e.target && e.target.closest && e.target.closest('button, a, math-field, input, textarea, select')) return;
    e.preventDefault();
    goNext();
  });
  function submit() {
    const fields = [...document.querySelectorAll('[data-answer-field]')], submitButton = document.getElementById('submit');
    if (fields.length && fields[0].dataset.locked) { goNext(); return; }
    if (!fields.length || !submitButton || submitButton.hidden) return;
    const p = state.questions[state.index];
    let r;
    try { r = gradeAnswer(p, fields.map(field => field.value || '')); }
    catch (_) { r = { status: 'unreadable', kind: 'incomplete', reason: 'ERROR', message: '答えを読み取れませんでした。書き方を確かめよう。' }; }
    if (!NyushiCore.consumes(r)) {
      // 空欄・書きかけは採点しない・消費しない・記録しない。そのまま入力を続けられる
      const box = document.getElementById('message');
      box.innerHTML = `<div class="feedback is-pending" role="status"><div class="answer-reaction" aria-hidden="true">?</div><div><strong>${esc(r.message || '答えを入力してから決定しよう。')}</strong></div></div>`;
      if (followVirtualKeyboard.update) followVirtualKeyboard.update();
      fields[0].focus();
      return;
    }
    lockAndRecord(r);
  }
  function lockAndRecord(r) {
    lockFields();
    document.getElementById('hint').disabled = true;
    const submitButton = document.getElementById('submit'); submitButton.disabled = true; submitButton.hidden = true;
    const p = state.questions[state.index], ok = r.status === 'correct';
    const entry = { p, ok, mark: markOf(r), code: r.code || '', raw: r.raw || '', studentLatex: r.studentLatex || null };
    state.answers.push(entry);
    const view = feedbackView(r), box = document.getElementById('message');
    const msg = (r.message || view.note) ? `<p class="judge-message">${esc([r.message, view.note].filter(Boolean).map(t => /[。！？!?]$/.test(t) ? t : t + '。').join(''))}</p>` : '';
    box.innerHTML = `<div class="feedback ${view.cls}"><div class="answer-reaction" aria-hidden="true">${view.icon}</div><div><strong>${view.title}</strong>${ok ? '<p>次の問題へ進もう。</p>' : `${msg}<p>あなたの答え：${studentAnswerHtml(entry)}</p><p>正しい答え：${mathText('x=' + p.answerLatex)}</p><p>${p.workedSolution}</p>`}</div></div><button class="primary" id="next">${state.index + 1 === state.questions.length ? '結果を見る' : '次へ'}</button>`;
    focusNext();
    if (followVirtualKeyboard.update) followVirtualKeyboard.update();
    if (ok && window.confetti) confetti({ particleCount: 38, spread: 52, startVelocity: 24, origin: { x: .35, y: .58 }, colors: ['#235a9f', '#64a6e8', '#f4c95d'] });
    typeset();
  }
  function next() { state.index++; state.index < state.questions.length ? renderQuestion() : finish(); }
  function finish() { state.screen = 'RESULT'; const score = state.answers.filter(a => a.ok).length; if (state.sessionMode === 'normal') { const failed = state.answers.filter(a => !a.ok).map(a => ({ tag: a.p.subskillTag, difficulty: a.p.difficulty, seed: a.p.seed })); saveCourse({ highest: Math.max(data().highest || 0, score), failed }); const items = [{ when: new Date().toLocaleString('ja-JP'), score, status: score >= PASS_THRESHOLD ? 'clear' : 'challenging' }, ...history()].slice(0,20); store.set(KEYS.history, JSON.stringify({ schemaVersion: 2, items })); if (score >= PASS_THRESHOLD && window.confetti) confetti({ particleCount: 110, spread: 70, origin: { y: .65 } }); } renderResult(score); }
  function renderResult(score) { const failures = state.answers.filter(a => !a.ok); const normal = state.sessionMode === 'normal'; app.innerHTML = `<section class="screen"><article class="result-body"><p>${normal ? (score >= PASS_THRESHOLD ? 'クリア！ よくできました。' : 'もう一度、解き方を確かめよう。') : (failures.length ? 'もう一度、まちがいを直そう。' : '復習できました！')}</p><div class="score">${score} / ${state.questions.length}</div><div class="review-list">${state.answers.map((a,i) => `<div class="review-item"><strong class="${a.ok ? 'ok' : 'ng'}">Q${i+1} ${a.mark || (a.ok ? '○' : '×')}</strong><div>あなたの答え：${studentAnswerHtml(a)}</div><div>正答：${mathText('x=' + a.p.answerLatex)}</div></div>`).join('')}</div><div class="result-actions">${normal && failures.length ? '<button class="primary" id="review">まちがいだけ復習</button>' : ''}<button class="secondary" id="again">もう一度</button><button class="secondary" id="home">ホームへ</button></div></article></section>`; document.getElementById('again').onclick = startNormal; document.getElementById('home').onclick = renderHome; const review = document.getElementById('review'); if (review) review.onclick = startReview; typeset(); }
  function startReview() { const failed = state.answers.filter(a => !a.ok); const questions = failed.map((a,i) => Q.makeProblem(a.p.subskillTag, a.p.difficulty, Q.hash32(`${a.p.seed}|review|${state.round}|${i}`), 0)); state = { screen: 'QUESTION', sessionMode: 'review', questions, index: 0, answers: [], round: state.round + 1 }; renderQuestion(); }
  function quit() { if (state.sessionMode === 'normal' && confirm('中断してホームへ戻りますか？')) { const items = [{ when: new Date().toLocaleString('ja-JP'), score: state.answers.filter(a => a.ok).length, status: 'interrupted' }, ...history()].slice(0,20); store.set(KEYS.history, JSON.stringify({ schemaVersion: 2, items })); renderHome(); } else if (state.sessionMode === 'review' && confirm('復習をやめてホームへ戻りますか？')) renderHome(); }
  function renderQuestion() {
    state.screen = 'QUESTION';
    window.scrollTo(0, 0);
    const p = state.questions[state.index], n = state.index + 1, denom = state.questions.length, hasTwoAnswers = p.answerSpec.canonicalValue.length === 2, acceptsPlusMinus = Array.isArray(p.answerList) && p.answerList.length === 1 && /^\\pm/.test(p.answerList[0]), needsComma = hasTwoAnswers && !acceptsPlusMinus;
    app.innerHTML = `<section class="screen play"><header class="topbar"><button class="secondary" id="quit">中断</button><h2>${state.sessionMode === 'review' ? 'まちがいだけ復習' : '二次方程式'}</h2><strong>Q ${n} / ${denom}</strong></header><div class="progress"><span style="width:${(n - 1) / denom * 100}%"></span></div><div class="work-layout"><article class="problem-card"><p class="question">${esc(p.promptParts[0].value)}</p><p class="math">${mathText(p.promptParts[1].value)}</p><label for="answer-field">解を入力</label><div class="answer-line"><span class="answer-prefix" aria-hidden="true">${mathText('x=')}</span><div class="input-wrap answer-input-wrap"><math-field id="answer-field" data-answer-field aria-label="解を入力してください"></math-field></div><div class="tools input-tools"><button class="secondary" id="insert-pm" type="button">±</button><button class="secondary" id="insert-comma" type="button">,</button><button class="secondary" id="insert-root" type="button">√</button><button class="secondary" id="insert-fraction" type="button">分数</button></div></div><p class="helper">${hasTwoAnswers ? (acceptsPlusMinus ? '※ 符号が違う2つの解は、±でまとめても、,（カンマ）で分けても入力できるよ。' : needsComma ? '※ 解を2つに分けて書くときは、,（カンマ）を使って入力してね。' : '※ 解だけを入力してね。') : '※ 解だけを入力してね。'}</p><div class="tools"><button class="primary" id="submit" disabled>決定</button></div><div id="message"></div></article><aside class="support-card"><h2>ヒント・解説</h2><button class="secondary hint-button" id="hint">ヒント1を見る</button><div class="support-content" id="support-content"><p>式の形を見ながら、ヒントを順に使おう。</p></div></aside></div></section>`;
    document.querySelector('.helper').insertAdjacentHTML('afterend', '<div class="handwriting-tools" role="group" aria-label="手書きメモ"><button class="secondary" id="handwriting-pen" type="button" aria-pressed="false">ペン</button><button class="secondary" id="handwriting-eraser" type="button" aria-pressed="false">消しゴム</button><button class="secondary" id="handwriting-clear" type="button" disabled>全消去</button></div>');
    bindHandwritingControls();
    document.getElementById('quit').onclick = quit;
    document.getElementById('hint').onclick = showHint;
    document.getElementById('submit').onclick = submit;
    let activeField = document.getElementById('answer-field');
    // ボタンで式を入れる。√・分数はプレースホルダ型で、入れたあとカーソルを枠の中へ置く
    const insertMath = (latex) => {
      const field = activeField || document.getElementById('answer-field');
      if (!field || field.dataset.locked) return;
      let inserted = false;
      try { field.insert(latex, { selectionMode: 'placeholder', focus: true }); inserted = true; } catch (_) {}
      if (!inserted) { try { field.executeCommand(['insert', latex, { selectionMode: 'placeholder', focus: true }]); } catch (_) {} }
      field.focus();
    };
    document.getElementById('insert-pm').onclick = () => insertMath('\\pm');
    document.getElementById('insert-comma').onclick = () => insertMath(',');
    document.getElementById('insert-root').onclick = () => insertMath('\\sqrt{#0}');
    document.getElementById('insert-fraction').onclick = () => insertMath('\\frac{#0}{#?}');
    const fields = [...document.querySelectorAll('[data-answer-field]')], submitButton = document.getElementById('submit');
    customElements.whenDefined('math-field').then(() => {
      submitButton.disabled = false;
      fields.forEach(field => {
        field.addEventListener('focus', () => { activeField = field; });
        // Enter は部品の capture の keydown で受ける（IME 変換中・押しっぱなしでは決定しない）。欄ごとに1回だけ
        bindMathFieldSubmit(field, submit);
        // 空白キーで数字がくっつかない（-2 5 が -25 にならない）ように、空白を \\: として残す。採点では書きかけ扱い
        try { field.mathModeSpace = '\\:'; } catch (_) {}
        installSqrtImeFix(field);
      });
      followVirtualKeyboard(() => [document.querySelector('.answer-line'), document.querySelector('#message'), document.querySelector('#submit:not([hidden])'), document.querySelector('#next')]);
      fields[0].focus();
      if (followVirtualKeyboard.update) followVirtualKeyboard.update();
    }).catch(() => {});
    typeset();
  }
  function showHint() {
    const p = state.questions[state.index], support = document.getElementById('support-content'), button = document.getElementById('hint'), count = Number(support.dataset.hints || 0);
    if (count < p.hintSteps.length) {
      support.dataset.hints = count + 1;
      const step = p.hintSteps[count];
      support.insertAdjacentHTML('beforeend', `<section class="hint-step"><div class="hint-step-heading"><span class="hint-step-badge">${count + 1}</span><strong>ヒント${count + 1}</strong></div><p>${esc(step.text)}</p>${step.formula ? `<p class="formula-label">乗法公式</p><div class="hint-math">${mathText(step.formula)}</div>` : ''}<div class="hint-math">${mathText(step.math)}</div></section>`);
      button.textContent = count + 1 < p.hintSteps.length ? `ヒント${count + 2}を見る` : '答えを見る';
      typeset().then(() => support.scrollTo({ top: support.scrollHeight, behavior: 'smooth' }));
      return;
    }
    if (!confirm('⚠️ 次のヒントは答えだよ！ この問題はギブアップになります。')) return;
    lockFields();
    button.disabled = true; const submitButton = document.getElementById('submit'); submitButton.disabled = true; submitButton.hidden = true;
    state.answers.push({ p, ok: false, code: 'GIVE_UP', raw: '' });
    support.insertAdjacentHTML('beforeend', `<section class="hint-step final-step"><div class="hint-step-heading"><strong>答え・解説</strong></div><p>${p.workedSolution}</p></section>`);
    document.getElementById('message').innerHTML = `<div class="feedback bad"><strong>答えまで確認しました。</strong></div><button class="primary" id="next">${state.index + 1 === state.questions.length ? '結果を見る' : '次へ'}</button>`;
    focusNext();
    if (followVirtualKeyboard.update) followVirtualKeyboard.update();
    typeset().then(() => support.scrollTo({ top: support.scrollHeight, behavior: 'smooth' }));
  }
  setupHandwriting();
  const renderHomeBase = renderHome, renderResultBase = renderResult;
  renderHome = function () { handwriting.setVisible(false); return renderHomeBase(); };
  renderResult = function (score) { handwriting.setVisible(false); return renderResultBase(score); };
  renderHome();
}());
