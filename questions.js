/* Original deterministic question generators for D2-EQ3. */
(function () {
  'use strict';
  const COURSE_ID = 'quadratic-equation';
  const RNG_VERSION = 'mulberry32-v1';
  const SLOT_PLAN = [
    ['eq3.sqrt', 1], ['eq3.factor', 1], ['eq3.repeat', 2], ['eq3.formula_int', 2],
    ['eq3.formula_radical', 2], ['eq3.factor', 2], ['eq3.sqrt', 2], ['eq3.formula_int', 2],
    ['eq3.formula_radical', 3], ['eq3.transfer', 3]
  ];
  function hash32(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
  function squareFree(n) { let outside = 1, inside = n; for (let p = 2; p * p <= inside; p++) while (inside % (p * p) === 0) { outside *= p; inside /= p * p; } return [outside, inside]; }
  function rat(n, d = 1) { if (d < 0) [n, d] = [-n, -d]; const g = gcd(n, d); return { n: n / g, d: d / g }; }
  function latexRat(q) { if (q.d === 1) return String(q.n); return `\\frac{${q.n}}{${q.d}}`; }
  function fmtSurd(s) { const a = s.a, b = s.b; const aText = a.n ? latexRat(a) : ''; const sign = b.n < 0 ? '-' : (aText ? '+' : ''); const absB = rat(Math.abs(b.n), b.d); const bText = absB.n === absB.d ? '' : latexRat(absB); return `${aText}${sign}${bText}\\sqrt{${s.r}}`; }
  function qLatex(a, b, c) { const A = a === 1 ? 'x^2' : a === -1 ? '-x^2' : `${a}x^2`; const B = b ? `${b > 0 ? '+' : ''}${b === 1 ? '' : b === -1 ? '-' : b}x` : ''; const C = c ? `${c > 0 ? '+' : ''}${c}` : ''; return `${A}${B}${C}=0`; }
  function signedFactor(root) { return root < 0 ? `(x+${Math.abs(root)})` : `(x-${root})`; }
  function factorPairs(n) { const pairs = []; for (let d = 1; d * d <= n; d++) if (n % d === 0) pairs.push(`${d}\\times${n / d}`); return pairs.join(',\\quad '); }
  const multiplicationFormula = `\\begin{aligned}[t]①\\;&x^2+(a+b)x+ab=(x+a)(x+b)\\\\②\\;&x^2+2ax+a^2=(x+a)^2\\\\③\\;&x^2-2ax+a^2=(x-a)^2\\\\④\\;&x^2-a^2=(x+a)(x-a)\\end{aligned}`;
  function makeHintSteps(tag, equation, params, a, b, c, answerLatex) {
    if (tag === 'eq3.sqrt') {
      const [outside, inside] = squareFree(params.k), root = inside === 1 ? `${outside}` : `${outside === 1 ? '' : outside}\\sqrt{${inside}}`;
      return [
        { text: '「2乗してこの数になるもの」を考えます。', math: `x^2=${params.k}` },
        { text: '両辺の平方根を考えます。正と負の2つをまとめて、± を使います。', math: `x=\\pm\\sqrt{${params.k}}` },
        { text: '根号をできるだけ簡単にします。', math: `\\sqrt{${params.k}}=${root}` }
      ];
    }
    if (tag === 'eq3.factor' || tag === 'eq3.transfer') {
      const roots = params.roots, m = -roots[0], n = -roots[1], standard = qLatex(a, b, c), isTransfer = tag === 'eq3.transfer';
      if (isTransfer) return [
        { text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: equation, formula: multiplicationFormula },
        { text: '右辺の数を左辺へ移して、右辺を 0 にそろえます。', math: standard },
        { text: '①の公式が使えます。真ん中の係数は2数を足した数、最後の項は2数をかけた数です。', math: `x^2+(a+b)x+ab=(x+a)(x+b)` },
        { text: `「足して ${b}、かけて ${c}」になる2数を探します。`, math: `a+b=${b},\\quad a\\times b=${c}` },
        { text: '見つけた2数を入れて、左辺を因数分解します。', math: `${signedFactor(roots[0])}${signedFactor(roots[1])}=0` },
        { text: '積が0なら、どちらかの因数が0です。2つの式に分けて考えます。', math: `${signedFactor(roots[0]).slice(1,-1)}=0,\\quad ${signedFactor(roots[1]).slice(1,-1)}=0` }
      ];
      return [
        { text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: standard, formula: multiplicationFormula },
        { text: '①の公式が使えます。真ん中の係数は2数を足した数、最後の項は2数をかけた数です。', math: `x^2+(a+b)x+ab=(x+a)(x+b)` },
        { text: `「足して ${b}、かけて ${c}」になる2数を探します。`, math: `a+b=${b},\\quad a\\times b=${c}` },
        { text: `見つけた2数を入れて、左辺を因数分解します。`, math: `${signedFactor(roots[0])}${signedFactor(roots[1])}=0` },
        { text: '積が0なら、どちらかの因数が0です。2つの式に分けて考えます。', math: `${signedFactor(roots[0]).slice(1,-1)}=0,\\quad ${signedFactor(roots[1]).slice(1,-1)}=0` }
      ];
    }
    if (tag === 'eq3.repeat') {
      const middle = Math.abs(b / 2), sign = b < 0 ? '-' : '+';
      return [
        { text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: equation, formula: multiplicationFormula },
        { text: `この問題では ${(b < 0 ? '(A-B)^2' : '(A+B)^2')} の公式が使えます。最初の項 x² を A² と見ます。`, math: `A=x` },
        { text: `真ん中の項 ${b}x が 2ax の部分になるかを見ます。`, math: `2\\cdot(${sign}${middle})\\cdot x=${b}x` },
        { text: '最後の項が a² と同じかを確かめます。', math: `(${sign}${middle})^2=${c}` },
        { text: '公式を使って同じ因数の2乗に直し、次はその因数を0と考えます。', math: `(x${sign}${middle})^2=0` }
      ];
    }
    if (tag === 'eq3.formula_radical') {
      const k = -c, rootOnly = answerLatex.replace(/^\\pm/, '');
      return [
        { text: 'x²の項と定数項だけの式です。定数項を右辺へ移して、平方根を考える形にします。', math: equation },
        { text: '定数項を右辺へ移します。', math: `${a}x^2=${k}` },
        { text: `両辺を ${a} で割って、x²だけにします。`, math: `x^2=\\frac{${k}}{${a}}` },
        { text: '両辺の平方根を考えます。正と負の2つをまとめて、± を使います。', math: `x=\\pm\\sqrt{\\frac{${k}}{${a}}}` },
        { text: '根号をできるだけ簡単にします。係数が平方数なので、分母を有理化する必要はありません。', math: `\\sqrt{\\frac{${k}}{${a}}}=${rootOnly}` }
      ];
    }
    const D = b * b - 4 * a * c, [out, inn] = squareFree(D), simplifiedRoot = inn === 1 ? String(out) : `${out === 1 ? '' : out}\\sqrt{${inn}}`;
    return [
      { text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: equation, formula: multiplicationFormula },
      { text: '係数を比べると、3つの乗法公式のどれにも当てはまりません。因数分解も難しいので、解の公式を使います。', math: `a=${a},\\quad b=${b},\\quad c=${c}` },
      { text: '使う公式を確認します。符号の −b と、分母の 2a に注意します。', math: `x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}` },
      { text: 'この問題の数を公式へ代入し、根号の中を計算します。', math: `${b}^2-4\\cdot${a}\\cdot(${c})=${D}` },
      { text: '根号をできるだけ簡単にしてから、分子と分母を整理します。', math: `\\sqrt{${D}}=${simplifiedRoot}` }
    ];
  }
  function solutionFromRoots(p, q) { return { a: 1, b: -(p + q), c: p * q, solutions: [rat(p), rat(q)] }; }
  function makeProblem(tag, difficulty, seed, retry) {
    const r = rng(hash32(`${seed}|${tag}|${retry}|${COURSE_ID}`));
    let a, b, c, solutions, prompt, method, params, displayEquation;
    if (tag === 'eq3.sqrt') {
      const k = pick(r, difficulty === 1 ? [4, 9, 16, 25] : [2, 3, 5, 8, 12, 18]);
      const [outside, inside] = squareFree(k); a = 1; b = 0; c = -k; solutions = inside === 1 ? [rat(outside), rat(-outside)] : [{ a: rat(0), b: rat(outside), r: inside }, { a: rat(0), b: rat(-outside), r: inside }];
      prompt = `次の方程式を解きなさい。`; displayEquation = `x^2=${k}`; method = '両辺の平方根を考える'; params = { k };
    } else if (tag === 'eq3.repeat') {
      const root = pick(r, [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]); ({ a, b, c } = solutionFromRoots(root, root)); solutions = [rat(root)]; prompt = '次の方程式を解きなさい。'; displayEquation = qLatex(a, b, c); method = '左辺を完全平方（同じ因数の積）と見る'; params = { root };
    } else if (tag === 'eq3.factor' || tag === 'eq3.transfer') {
      const roots = pick(r, difficulty === 1 ? [[-4, 2], [-3, 1], [-2, 5], [2, 4]] : [[-5, 3], [-4, -1], [1, 6], [-3, 4]]); ({ a, b, c, solutions } = solutionFromRoots(roots[0], roots[1]));
      if (tag === 'eq3.transfer') { displayEquation = `x^2${b >= 0 ? '+' : ''}${b}x=${-c}`; params = { roots }; } else { displayEquation = qLatex(a, b, c); params = { roots }; }
      prompt = '次の方程式を解きなさい。'; method = tag === 'eq3.transfer' ? 'すべての項を左辺へ移項してから因数分解する' : '左辺を因数分解し、零積の法則を使う';
    } else if (tag === 'eq3.formula_int') {
      const item = pick(r, [[2, -7, 3], [2, 5, -3], [3, -4, -4], [2, -3, -5]]); [a, b, c] = item; const disc = b * b - 4 * a * c; const rootDisc = Math.sqrt(disc); solutions = [rat(-b + rootDisc, 2 * a), rat(-b - rootDisc, 2 * a)]; prompt = '次の方程式を解きなさい。'; displayEquation = qLatex(a, b, c); method = '解の公式へ a, b, c を対応させて代入する'; params = { a, b, c };
    } else {
      const item = pick(r, [[1, 0, -2], [4, 0, -3], [4, 0, -5], [9, 0, -2], [9, 0, -5]]); [a, b, c] = item; const D = b * b - 4 * a * c; const [out, inn] = squareFree(D); const den = 2 * a;
      solutions = [{ a: rat(-b, den), b: rat(out, den), r: inn }, { a: rat(-b, den), b: rat(-out, den), r: inn }];
      prompt = '次の方程式を解きなさい。'; displayEquation = qLatex(a, b, c); method = '定数項を移項し、係数で割ってから両辺の平方根を考える'; params = { a, b, c, k: -c, squareCoefficient: true };
    }
    const canonical = solutions.map(s => s.n !== undefined ? `r:${s.n}/${s.d}` : `s:${s.a.n}/${s.a.d}|${s.b.n}/${s.b.d}|${s.r}`).sort();
    const positiveSolution = solutions.find(s => s.n !== undefined ? s.n > 0 : s.b.n > 0);
    const answerLatex = tag === 'eq3.sqrt' || tag === 'eq3.formula_radical' ? `\\pm${positiveSolution.n !== undefined ? latexRat(positiveSolution) : fmtSurd(positiveSolution)}` : solutions.map(s => s.n !== undefined ? latexRat(s) : fmtSurd(s)).join(',\\;');
    const factorWork = params.roots ? `${signedFactor(params.roots[0])}${signedFactor(params.roots[1])}=0` : '';
    const formulaWork = tag === 'eq3.formula_int' ? `\\(x=\\frac{-(${b})\\pm\\sqrt{(${b})^2-4\\cdot(${a})\\cdot(${c})}}{2\\cdot(${a})}\\)` : '';
    const squareRootWork = tag === 'eq3.formula_radical' ? `定数項を右辺へ移すと\\(${a}x^2=${-c}\\)です。両辺を ${a} で割って\\(x^2=\\frac{${-c}}{${a}}\\)にし、両辺の平方根を考えます。` : '';
    const full = `${method}。\\(${displayEquation}\\) ${tag === 'eq3.factor' ? `を\\(${factorWork}\\)と因数分解します。` : tag === 'eq3.transfer' ? `を移項して\\(${qLatex(a,b,c)}\\)にします。` : ''}${squareRootWork}${formulaWork} を計算し、最も簡単な形に整理すると、\\(x=${answerLatex}\\)です。元の方程式へ代入して、左辺と右辺が一致することを確かめます。`;
    const hintSteps = makeHintSteps(tag, displayEquation, params, a, b, c, answerLatex);
    return { templateId: tag, courseId: COURSE_ID, subskillTag: tag, difficulty, generatedParams: params, seed, fingerprint: `${tag}:${canonical.join('|')}`, promptParts: [{ type: 'text', value: prompt }, { type: 'math', value: displayEquation }], answerSpec: { kind: 'quadraticSurdSet', canonicalValue: canonical, formPolicy: { requireReducedFraction: true, requireExactRadical: true, orderMatters: false } }, answerLatex, equation: { a, b, c }, eligibleForD2Mix: tag === 'eq3.formula_int' || tag === 'eq3.formula_radical', evidenceYears: tag.startsWith('eq3.formula') ? ['R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08'] : [], misconceptionCodes: ['EQ3-MISSING', 'EQ3-PLUSMINUS', 'EQ3-SIMPLIFY'], hints: [hintSteps[0].text, hintSteps[1].text, full], hintSteps, workedSolution: full, generatorConstraints: { realRootsOnly: true }, provenance: 'Original generated problem structure; no past-exam text or figures.' };
  }
  function buildSession(sessionSeed, overrides) { const used = new Set(); return SLOT_PLAN.map(([tag, difficulty], index) => { const forced = overrides && overrides[index]; const useTag = forced || tag; for (let retry = 0; retry < 50; retry++) { const p = makeProblem(useTag, difficulty, hash32(`${sessionSeed}|normal|${index}`), retry); if (!used.has(p.fingerprint)) { used.add(p.fingerprint); return p; } } throw new Error('問題生成に失敗しました。'); }); }
  window.QuadraticQuestions = { COURSE_ID, RNG_VERSION, SLOT_PLAN, buildSession, makeProblem, hash32, rat, fmtSurd };
}());
