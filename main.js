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
    const protectedTarget = target => Boolean(target.closest('button, math-field, input, textarea, select, a, [role="button"], label'));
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
  function renderQuestion() { state.screen = 'QUESTION'; const p = state.questions[state.index], n = state.index + 1, denom = state.questions.length; app.innerHTML = `<section class="screen"><header class="topbar"><button class="secondary" id="quit">中断</button><h2>${state.sessionMode === 'review' ? 'まちがいだけ復習' : '二次方程式'}</h2><strong>Q ${n} / ${denom}</strong></header><div class="progress"><span style="width:${(n - 1) / denom * 100}%"></span></div><article class="question-body"><p class="question">${esc(p.promptParts[0].value)}</p><p class="math">${mathText(p.promptParts[1].value)}</p><label for="answer-field">解を入力</label><div class="input-wrap"><math-field id="answer-field" virtual-keyboard-mode="off" inputmode="latin" aria-label="解を入力してください"></math-field></div><p class="helper">※ 半角英数字で入力してね。解が2つなら、カンマか ± で表せます。</p><div class="tools"><button class="secondary" id="hint">ヒント</button><button class="primary" id="submit">決定</button></div><div id="message"></div></article></section>`; document.getElementById('quit').onclick = quit; document.getElementById('hint').onclick = showHint; document.getElementById('submit').onclick = submit; const mf = document.getElementById('answer-field'); mf.addEventListener('compositionend', () => { mf.value = toHalfWidth(mf.value); }); mf.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }); typeset(); }
  function toHalfWidth(s) { return s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, x => String.fromCharCode(x.charCodeAt(0) - 0xFEE0)).replace(/[＋]/g,'+').replace(/[－ー−]/g,'-').replace(/[，、】【]/g,','); }
  function showHint() { const p = state.questions[state.index], box = document.getElementById('message'), count = Number(box.dataset.hints || 0); if (count === 2) { if (!confirm('⚠️ 次のヒントは答えだよ！ この問題はギブアップになります。')) return; lockAndRecord(false, 'GIVE_UP', p.hints[2], ''); return; } box.dataset.hints = count + 1; box.innerHTML = `<div class="hint"><strong>ヒント ${count + 1}</strong><p>${count === 0 ? esc(p.hints[0]) : esc(p.hints[1])}</p></div>`; typeset(); }
  function submit() { const fields = [...document.querySelectorAll('[data-answer-field]')]; if (!fields.length || fields[0].disabled) return; const raw = fields.map(field => { const normalized = toHalfWidth(field.value || ''); if (field.value !== normalized) field.value = normalized; return normalized; }).filter(Boolean).join(','); const result = grade(raw, state.questions[state.index]); if (result.ok) lockAndRecord(true, '', '次の問題へ進もう。', raw); else { const note = result.code === 'EQ3-PLUSMINUS' ? '根号が外れる場合は、2つの解を ,（カンマ）で分けて入力しよう。' : ''; lockAndRecord(false, result.code, `${note}${state.questions[state.index].workedSolution}`, raw); } }
  function lockAndRecord(ok, code, detail, raw) { document.querySelectorAll('[data-answer-field]').forEach(field => { field.disabled = true; }); document.getElementById('hint').disabled = true; const submitButton = document.getElementById('submit'); submitButton.disabled = true; submitButton.hidden = true; const p = state.questions[state.index]; state.answers.push({ p, ok, code, raw }); const box = document.getElementById('message'); box.innerHTML = `<div class="feedback ${ok ? 'is-correct' : 'bad is-wrong'}"><div class="answer-reaction" aria-hidden="true">${ok ? '✓' : '!'}</div><div><strong>${ok ? '正解！' : 'もう一度確認しよう'}</strong>${ok ? `<p>${esc(detail)}</p>` : `<p>あなたの答え：${mathText(raw || '\\text{未入力}')}</p><p>正しい答え：${mathText('x=' + p.answerLatex)}</p><p>${detail}</p>`}</div></div><button class="primary" id="next">${state.index + 1 === state.questions.length ? '結果を見る' : '次へ'}</button>`; document.getElementById('next').onclick = next; if (ok && window.confetti) confetti({ particleCount: 38, spread: 52, startVelocity: 24, origin: { x: .35, y: .58 }, colors: ['#235a9f', '#64a6e8', '#f4c95d'] }); typeset(); }
  function next() { state.index++; state.index < state.questions.length ? renderQuestion() : finish(); }
  function finish() { state.screen = 'RESULT'; const score = state.answers.filter(a => a.ok).length; if (state.sessionMode === 'normal') { const failed = state.answers.filter(a => !a.ok).map(a => ({ tag: a.p.subskillTag, difficulty: a.p.difficulty, seed: a.p.seed })); saveCourse({ highest: Math.max(data().highest || 0, score), failed }); const items = [{ when: new Date().toLocaleString('ja-JP'), score, status: score >= PASS_THRESHOLD ? 'clear' : 'challenging' }, ...history()].slice(0,20); store.set(KEYS.history, JSON.stringify({ schemaVersion: 2, items })); if (score >= PASS_THRESHOLD && window.confetti) confetti({ particleCount: 110, spread: 70, origin: { y: .65 } }); } renderResult(score); }
  function renderResult(score) { const failures = state.answers.filter(a => !a.ok); const normal = state.sessionMode === 'normal'; app.innerHTML = `<section class="screen"><article class="result-body"><p>${normal ? (score >= PASS_THRESHOLD ? 'クリア！ よくできました。' : 'もう一度、解き方を確かめよう。') : (failures.length ? 'もう一度、まちがいを直そう。' : '復習できました！')}</p><div class="score">${score} / ${state.questions.length}</div><div class="review-list">${state.answers.map((a,i) => `<div class="review-item"><strong class="${a.ok ? 'ok' : 'ng'}">Q${i+1} ${a.ok ? '○' : '×'}</strong><div>あなたの答え：${mathText(a.raw || '\\text{未入力}')}</div><div>正答：${mathText('x=' + a.p.answerLatex)}</div></div>`).join('')}</div><div class="result-actions">${normal && failures.length ? '<button class="primary" id="review">まちがいだけ復習</button>' : ''}<button class="secondary" id="again">もう一度</button><button class="secondary" id="home">ホームへ</button></div></article></section>`; document.getElementById('again').onclick = startNormal; document.getElementById('home').onclick = renderHome; const review = document.getElementById('review'); if (review) review.onclick = startReview; typeset(); }
  function startReview() { const failed = state.answers.filter(a => !a.ok); const questions = failed.map((a,i) => Q.makeProblem(a.p.subskillTag, a.p.difficulty, Q.hash32(`${a.p.seed}|review|${state.round}|${i}`), 0)); state = { screen: 'QUESTION', sessionMode: 'review', questions, index: 0, answers: [], round: state.round + 1 }; renderQuestion(); }
  function quit() { if (state.sessionMode === 'normal' && confirm('中断してホームへ戻りますか？')) { const items = [{ when: new Date().toLocaleString('ja-JP'), score: state.answers.filter(a => a.ok).length, status: 'interrupted' }, ...history()].slice(0,20); store.set(KEYS.history, JSON.stringify({ schemaVersion: 2, items })); renderHome(); } else if (state.sessionMode === 'review' && confirm('復習をやめてホームへ戻りますか？')) renderHome(); }
  function gcd(a,b) { a=Math.abs(a); b=Math.abs(b); while(b)[a,b]=[b,a%b]; return a||1; }
  function R(n,d=1) { if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||!d) throw Error(); if(d<0)[n,d]=[-n,-d]; const g=gcd(n,d); return {n:n/g,d:d/g}; }
  // Restricted parser: accepts exact rational terms and one square-free radical only.
  function cleanLatex(s) { return toHalfWidth(s).replace(/\\left|\\right|\\[,;]/g,'').replace(/\\times/g,'*').replace(/\\pm/g,'±').replace(/\\sqrt\{(\d+)\}/g,'S($1)').replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g,'$1/$2').replace(/\\frac\{([^{}]+)\}\{(\d+)\}/g,'($1)/$2').replace(/(\d*)S\((\d+)\)\/(\d+)/g,'($1S($2))/$3').replace(/[{}]/g,''); }
  function readRat(s) { const m=s.match(/^(\d+)(?:\/(\d+))?$/); if(!m) throw Error(); const n=Number(m[1]),d=Number(m[2]||1),q=R(n,d); return { q, simplified: !m[2] || gcd(n,d)===1 }; }
  function parseAtom(text, allowRationalSum=false) { let s=text.trim(); if(!s)throw Error(); if(/\d\.\d|e/i.test(s))throw Object.assign(Error(),{code:'NOT_SIMPLIFIED'}); if(s.startsWith('x='))s=s.slice(2); let sign=1;if(s[0]==='-'||s[0]==='+'){sign=s[0]==='-'?-1:1;s=s.slice(1);} let outer=R(1), simplified=true; const fm=s.match(/^\((.+)\)\/(\d+)$/); if(fm){s=fm[1];outer=R(1,Number(fm[2]));} const pieces=s.replace(/-/g,'+-').split('+').filter(Boolean); let a=R(0),b=R(0),rad=0,rationalTerms=0,surdTerms=0; for(let part of pieces){let ps=1;if(part[0]==='-'){ps=-1;part=part.slice(1);} const sm=part.match(/^(\d*(?:\/\d+)?)?S\((\d+)\)$/); if(sm){if(++surdTerms>1)throw Error();const c=readRat(sm[1]||'1'); simplified&&=c.simplified;let n=Number(sm[2]),out=1,inn=n;for(let p=2;p*p<=inn;p++)while(inn%(p*p)===0){out*=p;inn/=p*p;}if(out!==1)simplified=false;if(rad&&rad!==inn)throw Error();rad=inn;b=R(b.n*c.q.d+ps*c.q.n*out*b.d,b.d*c.q.d);}else{if(++rationalTerms>1&&!allowRationalSum)throw Error();const q=readRat(part);simplified&&=q.simplified;a=R(a.n*q.q.d+ps*q.q.n*a.d,a.d*q.q.d);}} a=R(a.n*outer.n,a.d*outer.d);b=R(b.n*outer.n,b.d*outer.d);if(sign<0){a=R(-a.n,a.d);b=R(-b.n,b.d);} if(!rad||!b.n)return {key:`r:${a.n}/${a.d}`,simplified};return {key:`s:${a.n}/${a.d}|${b.n}/${b.d}|${rad}`,simplified}; }
  function grade(raw,p) { try { const s=cleanLatex(raw); if(!s) return {ok:false,code:'INCOMPLETE_ANSWER'}; const exact=p.answerSpec.canonicalValue; const chunks=s.split(/[,、]/).filter(Boolean); let values=[]; for(const c of chunks){ if(c.startsWith('±')){const r=c.slice(1); if(!r)throw Error(); values.push(parseAtom(r),parseAtom('-'+r)); } else if(c.includes('±')){const [l,r]=c.split('±'); if(!l||!r)throw Error(); values.push(parseAtom(l+'+'+r,true),parseAtom(l+'-'+r,true)); } else values.push(parseAtom(c)); } const got=[...new Set(values.map(v=>v.key))].sort(); if(got.join('|')===exact.join('|') && values.every(v=>v.simplified))return {ok:true}; if(got.length<exact.length)return {ok:false,code:'EQ3-MISSING'}; if(!values.every(v=>v.simplified))return {ok:false,code:'NOT_SIMPLIFIED'}; return {ok:false,code:'UNCLASSIFIED'}; } catch(e) { return {ok:false,code:e.code||'UNCLASSIFIED'}; } }
  function renderQuestion() {
    state.screen = 'QUESTION';
    const p = state.questions[state.index], n = state.index + 1, denom = state.questions.length, hasTwoAnswers = p.answerSpec.canonicalValue.length === 2, needsComma = p.subskillTag === 'eq3.factor' || p.subskillTag === 'eq3.transfer', acceptsPlusMinus = p.subskillTag === 'eq3.sqrt' || p.subskillTag.startsWith('eq3.formula');
    app.innerHTML = `<section class="screen play"><header class="topbar"><button class="secondary" id="quit">中断</button><h2>${state.sessionMode === 'review' ? 'まちがいだけ復習' : '二次方程式'}</h2><strong>Q ${n} / ${denom}</strong></header><div class="progress"><span style="width:${(n - 1) / denom * 100}%"></span></div><div class="work-layout"><article class="problem-card"><p class="question">${esc(p.promptParts[0].value)}</p><p class="math">${mathText(p.promptParts[1].value)}</p><label for="answer-field">解を入力</label><div class="answer-line"><span class="answer-prefix" aria-hidden="true">${mathText('x=')}</span><div class="input-wrap answer-input-wrap"><math-field id="answer-field" data-answer-field virtual-keyboard-mode="off" inputmode="latin" aria-label="解を入力してください"></math-field></div><div class="tools input-tools"><button class="secondary" id="insert-pm" type="button">±</button><button class="secondary" id="insert-comma" type="button">,</button><button class="secondary" id="insert-root" type="button">√</button><button class="secondary" id="insert-fraction" type="button">分数</button></div></div><p class="helper">${hasTwoAnswers ? (acceptsPlusMinus ? '※ 符号が違う2つの解は、±でまとめても、,（カンマ）で分けても入力できるよ。' : needsComma ? '※ 解を2つに分けて書くときは、,（カンマ）を使って入力してね。' : '※ 解だけを入力してね。') : '※ 解だけを入力してね。'}</p><div class="tools"><button class="primary" id="submit" disabled>決定</button></div><div id="message"></div></article><aside class="support-card"><h2>ヒント・解説</h2><button class="secondary hint-button" id="hint">ヒント1を見る</button><div class="support-content" id="support-content"><p>式の形を見ながら、ヒントを順に使おう。</p></div></aside></div></section>`;
    document.querySelector('.helper').insertAdjacentHTML('afterend', '<div class="handwriting-tools" role="group" aria-label="手書きメモ"><button class="secondary" id="handwriting-pen" type="button" aria-pressed="false">ペン</button><button class="secondary" id="handwriting-eraser" type="button" aria-pressed="false">消しゴム</button><button class="secondary" id="handwriting-clear" type="button" disabled>全消去</button></div>');
    bindHandwritingControls();
    document.getElementById('quit').onclick = quit;
    document.getElementById('hint').onclick = showHint;
    document.getElementById('submit').onclick = submit;
    let activeField = document.getElementById('answer-field'); const insertMath = (latex) => { const field = activeField || document.getElementById('answer-field'); let inserted = false; try { inserted = field.executeCommand(['insert', latex]) === true; } catch (_) {} if (!inserted) { try { field.insert(latex); } catch (_) {} } field.focus(); };
    document.getElementById('insert-pm').onclick = () => insertMath('\\pm');
    document.getElementById('insert-comma').onclick = () => insertMath(',');
    document.getElementById('insert-root').onclick = () => insertMath('\\sqrt{#?}');
    document.getElementById('insert-fraction').onclick = () => insertMath('\\frac{#0}{#?}');
    const fields = [...document.querySelectorAll('[data-answer-field]')], submitButton = document.getElementById('submit');
    customElements.whenDefined('math-field').then(() => { submitButton.disabled = false; fields.forEach(field => { let composing = false; const normalize = () => { const normalized = toHalfWidth(field.value); if (normalized !== field.value) field.value = normalized; }; field.addEventListener('focus', () => { activeField = field; }); field.addEventListener('compositionstart', () => { composing = true; }); field.addEventListener('compositionend', () => { composing = false; normalize(); }); field.addEventListener('input', normalize); field.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (composing || e.isComposing) return; e.preventDefault(); setTimeout(() => { normalize(); submit(); }, 60); }); }); fields[0].focus(); }).catch(() => {});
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
    document.querySelectorAll('[data-answer-field]').forEach(field => { field.disabled = true; });
    button.disabled = true; const submitButton = document.getElementById('submit'); submitButton.disabled = true; submitButton.hidden = true;
    state.answers.push({ p, ok: false, code: 'GIVE_UP', raw: '' });
    support.insertAdjacentHTML('beforeend', `<section class="hint-step final-step"><div class="hint-step-heading"><strong>答え・解説</strong></div><p>${p.workedSolution}</p></section>`);
    document.getElementById('message').innerHTML = `<div class="feedback bad"><strong>答えまで確認しました。</strong></div><button class="primary" id="next">${state.index + 1 === state.questions.length ? '結果を見る' : '次へ'}</button>`;
    document.getElementById('next').onclick = next;
    typeset().then(() => support.scrollTo({ top: support.scrollHeight, behavior: 'smooth' }));
  }
  setupHandwriting();
  const renderHomeBase = renderHome, renderResultBase = renderResult;
  renderHome = function () { handwriting.setVisible(false); return renderHomeBase(); };
  renderResult = function (score) { handwriting.setVisible(false); return renderResultBase(score); };
  renderHome();
}());
