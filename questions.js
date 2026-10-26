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
  function latexRat(q) { if (q.d === 1) return String(q.n); return q.n < 0 ? `-\\frac{${-q.n}}{${q.d}}` : `\\frac{${q.n}}{${q.d}}`; }
  function fmtSurd(s) { const a = s.a, b = s.b; const aText = a.n ? latexRat(a) : ''; const sign = b.n < 0 ? '-' : (aText ? '+' : ''); const absB = rat(Math.abs(b.n), b.d); const coef = absB.n === 1 ? '' : String(absB.n), body = `${coef}\\sqrt{${s.r}}`; return absB.d === 1 ? `${aText}${sign}${body}` : `${aText}${sign}\\frac{${body}}{${absB.d}}`; }
  function qLatex(a, b, c) { const A = a === 1 ? 'x^2' : a === -1 ? '-x^2' : `${a}x^2`; const B = b ? `${b > 0 ? '+' : ''}${b === 1 ? '' : b === -1 ? '-' : b}x` : ''; const C = c ? `${c > 0 ? '+' : ''}${c}` : ''; return `${A}${B}${C}=0`; }
  function signedFactor(root) { return root < 0 ? `(x+${Math.abs(root)})` : `(x-${root})`; }
  function factorPairs(n) { const pairs = []; for (let d = 1; d * d <= n; d++) if (n % d === 0) pairs.push(`${d}\\times${n / d}`); return pairs.join(',\\quad '); }
  const multiplicationFormula = `\\begin{aligned}[t]①\\;&x^2+(a+b)x+ab=(x+a)(x+b)\\\\②\\;&x^2+2ax+a^2=(x+a)^2\\\\③\\;&x^2-2ax+a^2=(x-a)^2\\\\④\\;&x^2-a^2=(x+a)(x-a)\\end{aligned}`;
  // 負の数だけかっこに入れる・−b の書き方（ヒントと解説で共通）
  function pn(v) { return v < 0 ? `(${v})` : `${v}`; }
  function minusOf(v) { return v < 0 ? `-${pn(v)}` : `-${v}`; }
  function signedText(v) { return v < 0 ? `−${Math.abs(v)}` : `${v}`; } // 文の中の数（全角のマイナス）
  function sqrtStep(k) { // √k の整理：{ kind, outside, inside, latex }
    const [outside, inside] = squareFree(k);
    if (inside === 1) return { kind: 'square', outside, inside, latex: `\\sqrt{${k}}=${outside}` };
    if (outside === 1) return { kind: 'simple', outside, inside, latex: `\\sqrt{${k}}` };
    return { kind: 'factor', outside, inside, latex: `\\sqrt{${k}}=\\sqrt{${outside * outside}\\times${inside}}=${outside}\\sqrt{${inside}}` };
  }
  function formulaIntParts(a, b, c) {
    const D = b * b - 4 * a * c, rD = Math.round(Math.sqrt(D)), den = 2 * a;
    const subst = `x=\\frac{${minusOf(b)}\\pm\\sqrt{${pn(b)}^2-4\\cdot${a}\\cdot${pn(c)}}}{2\\cdot${a}}=\\frac{${-b}\\pm\\sqrt{${D}}}{${den}}`;
    const split = `x=\\frac{${-b}+${rD}}{${den}}=${latexRat(rat(-b + rD, den))},\\ x=\\frac{${-b}-${rD}}{${den}}=${latexRat(rat(-b - rD, den))}`;
    return { D, rD, den, subst, split };
  }
  function makeHintSteps(tag, equation, params, a, b, c, answerLatex) {
    if (tag === 'eq3.sqrt') {
      const k = params.k, st = sqrtStep(k);
      const third = st.kind === 'simple'
        ? { text: `${k} は 4, 9, 16, …（整数の2乗の数）のどれでもわり切れないので、√${k} はこれ以上簡単にできません。`, math: `x=\\pm\\sqrt{${k}}` }
        : st.kind === 'square'
          ? { text: `${k}=${st.outside}² なので √${k}=${st.outside} となり、根号がはずれます。`, math: st.latex }
          : { text: `根号の中を（整数の2乗）×（数）の形にして、整数の2乗を根号の外へ出します。`, math: st.latex };
      return [
        { text: `x は「2乗すると ${k} になる数」です。そのような数は正と負の2つあります。`, math: `x^2=${k}` },
        { text: '両辺の平方根を考えます。正と負の2つをまとめて、± を使います。', math: `x=\\pm\\sqrt{${k}}` },
        third
      ];
    }
    if (tag === 'eq3.factor' || tag === 'eq3.transfer') {
      const roots = params.roots, standard = qLatex(a, b, c);
      const f1 = signedFactor(roots[0]), f2 = signedFactor(roots[1]);
      const common = [
        { text: '①の公式が使えます。真ん中の係数は2数を足した数、最後の項は2数をかけた数です。', math: `x^2+(a+b)x+ab=(x+a)(x+b)` },
        { text: `「足して ${b}、かけて ${c}」になる2数を探します。`, math: `a+b=${b},\\quad a\\times b=${c}` },
        { text: '見つけた2数を入れて、左辺を因数分解します。', math: `${f1}${f2}=0` },
        { text: '積が0なら、どちらかの因数が0です。2つの式に分けて考えます。', math: `${f1.slice(1, -1)}=0\\ \\text{または}\\ ${f2.slice(1, -1)}=0` }
      ];
      if (tag === 'eq3.transfer') return [
        { text: `右辺が0になっていません。まず右辺の ${signedText(-c)} を左辺へ移項して、右辺を0にします。移項すると符号が変わります。`, math: standard },
        { text: '次に、下の乗法公式のどれかに当てはまるかを考えます。', math: standard, formula: multiplicationFormula },
        ...common
      ];
      return [{ text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: standard, formula: multiplicationFormula }, ...common];
    }
    if (tag === 'eq3.repeat') {
      const A = Math.abs(b / 2), neg = b < 0, sg = neg ? '-' : '+', sgText = neg ? '−' : '+';
      return [
        { text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: equation, formula: multiplicationFormula },
        neg
          ? { text: '③の公式 x²−2ax+a²=(x−a)² が使えそうです。', math: `x^2-2ax+a^2=(x-a)^2` }
          : { text: '②の公式 x²+2ax+a²=(x+a)² が使えそうです。', math: `x^2+2ax+a^2=(x+a)^2` },
        { text: `真ん中の項 ${signedText(b)}x が ${neg ? '−' : ''}2ax になるように a を決めます。2a=${2 * A} なので a=${A} です。`, math: `${neg ? '-' : ''}2\\times${A}\\times x=${b}x` },
        { text: '最後の項が a² になっているか確かめます。', math: `${A}^2=${c}` },
        { text: `(x${sgText}${A})²=0 です。2乗して0になるのは0だけなので、x${sgText}${A}=0 と考えます。`, math: `(x${sg}${A})^2=0` }
      ];
    }
    if (tag === 'eq3.formula_radical') {
      const k = -c, s = Math.sqrt(a), rootOnly = answerLatex.replace(/^\\pm/, '');
      const first = { text: 'x の項がなく、x² の項と数の項だけの式です。x²=（数）の形にすれば、平方根の考えで解けます。', math: equation };
      if (a === 1) return [
        first,
        { text: '数の項を右辺へ移項します。', math: `x^2=${k}` },
        { text: '両辺の平方根を考えます。正と負の2つをまとめて、± を使います。', math: `x=\\pm\\sqrt{${k}}` }
      ];
      return [
        first,
        { text: '数の項を右辺へ移項します。', math: `${a}x^2=${k}` },
        { text: `両辺を ${a} でわって、x² だけにします。`, math: `x^2=\\frac{${k}}{${a}}` },
        { text: '両辺の平方根を考えます。正と負の2つをまとめて、± を使います。', math: `x=\\pm\\sqrt{\\frac{${k}}{${a}}}` },
        Number.isInteger(s)
          ? { text: `分母の ${a} は ${s} の2乗なので √${a}=${s} となり、分母の根号がはずれます。`, math: `\\sqrt{\\frac{${k}}{${a}}}=\\frac{\\sqrt{${k}}}{\\sqrt{${a}}}=\\frac{\\sqrt{${k}}}{${s}}` }
          : { text: '根号をできるだけ簡単にします。', math: `\\sqrt{\\frac{${k}}{${a}}}=${rootOnly}` }
      ];
    }
    const fp = formulaIntParts(a, b, c);
    return [
      { text: 'まず、下の乗法公式のどれかに当てはまるかを考えます。', math: equation, formula: multiplicationFormula },
      { text: `x² の係数が ${a} なので、①〜④の公式はそのままでは使えません。解の公式を使います。ax²+bx+c=0 と見比べて、a, b, c を読み取ります。`, math: `a=${a},\\quad b=${b},\\quad c=${c}` },
      { text: '解の公式を確認します。', math: `x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}` },
      { text: '公式に a, b, c を代入します。−b と 2a の符号に注意します。', math: fp.subst },
      { text: `${fp.D}=${fp.rD}² なので √${fp.D}=${fp.rD} となり、根号がはずれます。あとは + と − に分けて計算します。`, math: `x=\\frac{${-b}\\pm${fp.rD}}{${fp.den}}` }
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
      if (tag === 'eq3.transfer') { displayEquation = `x^2${b === 0 ? '' : b === 1 ? '+x' : b === -1 ? '-x' : `${b > 0 ? '+' : ''}${b}x`}=${-c}`; params = { roots }; } else { displayEquation = qLatex(a, b, c); params = { roots }; }
      prompt = '次の方程式を解きなさい。'; method = tag === 'eq3.transfer' ? 'すべての項を左辺へ移項してから因数分解する' : '左辺を因数分解し、零積の法則を使う';
    } else if (tag === 'eq3.formula_int') {
      const item = pick(r, [[2, -7, 3], [2, 5, -3], [3, -4, -4], [2, -3, -5]]); [a, b, c] = item; const disc = b * b - 4 * a * c; const rootDisc = Math.sqrt(disc); solutions = [rat(-b + rootDisc, 2 * a), rat(-b - rootDisc, 2 * a)]; prompt = '次の方程式を解きなさい。'; displayEquation = qLatex(a, b, c); method = '解の公式へ a, b, c を対応させて代入する'; params = { a, b, c };
    } else {
      const item = pick(r, [[1, 0, -2], [4, 0, -3], [4, 0, -5], [9, 0, -2], [9, 0, -5]]); [a, b, c] = item; const D = b * b - 4 * a * c; const [out, inn] = squareFree(D); const den = 2 * a;
      solutions = [{ a: rat(-b, den), b: rat(out, den), r: inn }, { a: rat(-b, den), b: rat(-out, den), r: inn }];
      prompt = '次の方程式を解きなさい。'; displayEquation = qLatex(a, b, c); method = a === 1 ? '定数項を移項してから両辺の平方根を考える' : '定数項を移項し、係数で割ってから両辺の平方根を考える'; params = { a, b, c, k: -c, squareCoefficient: true };
    }
    const canonical = solutions.map(s => s.n !== undefined ? `r:${s.n}/${s.d}` : `s:${s.a.n}/${s.a.d}|${s.b.n}/${s.b.d}|${s.r}`).sort();
    const positiveSolution = solutions.find(s => s.n !== undefined ? s.n > 0 : s.b.n > 0);
    const answerLatex = tag === 'eq3.sqrt' || tag === 'eq3.formula_radical' ? `\\pm${positiveSolution.n !== undefined ? latexRat(positiveSolution) : fmtSurd(positiveSolution)}` : solutions.map(s => s.n !== undefined ? latexRat(s) : fmtSurd(s)).join(',\\;');
    // 採点用の模範解答（NyushiCore.gradeSet に渡す。± を含む形はそのまま渡す）
    const answerList = tag === 'eq3.sqrt' || tag === 'eq3.formula_radical' ? [answerLatex] : solutions.map(s => s.n !== undefined ? latexRat(s) : fmtSurd(s));
    let body, howTo;
    if (tag === 'eq3.sqrt') {
      const st = sqrtStep(params.k);
      howTo = '両辺の平方根を考えます。';
      const tail = st.kind === 'simple' ? `\\(\\sqrt{${params.k}}\\) はこれ以上簡単にできないので、これが答えです。` : st.kind === 'factor' ? `\\(\\sqrt{${params.k}}=\\sqrt{${st.outside}^2\\times${st.inside}}=${st.outside}\\sqrt{${st.inside}}\\) なので、` : `\\(${st.latex}\\) なので、`;
      body = `\\(x^2=${params.k}\\) の両辺の平方根を考えると、\\(x=\\pm\\sqrt{${params.k}}\\) です。${st.kind === 'simple' ? tail : `${tail}\\(x=${answerLatex}\\) です。`}`;
    } else if (tag === 'eq3.repeat') {
      const f = signedFactor(params.root);
      howTo = `左辺を ${b < 0 ? '(x−a)²' : '(x+a)²'} の形に因数分解します。`;
      body = `\\(${displayEquation}\\) の左辺は \\(${f}^2\\) と因数分解できるので、\\(${f}^2=0\\) です。2乗して0になるのは0だけなので \\(${f.slice(1, -1)}=0\\) となり、\\(x=${answerLatex}\\) です。`;
    } else if (tag === 'eq3.factor' || tag === 'eq3.transfer') {
      const [f1, f2] = [signedFactor(params.roots[0]), signedFactor(params.roots[1])];
      howTo = tag === 'eq3.transfer'
        ? '右辺の数を左辺へ移項して右辺を0にしてから、左辺を因数分解し、「AB=0 ならば A=0 または B=0」を使います。'
        : '左辺を因数分解し、「AB=0 ならば A=0 または B=0」を使います。';
      const head = tag === 'eq3.transfer' ? `\\(${displayEquation}\\) の右辺の \\(${-c}\\) を左辺へ移項すると \\(${qLatex(a, b, c)}\\) です。左辺を因数分解すると` : `\\(${displayEquation}\\) の左辺を因数分解すると`;
      body = `${head} \\(${f1}${f2}=0\\) です。積が0なので、\\(${f1.slice(1, -1)}=0\\) または \\(${f2.slice(1, -1)}=0\\) となり、\\(x=${answerLatex}\\) です。`;
    } else if (tag === 'eq3.formula_int') {
      const fp = formulaIntParts(a, b, c);
      howTo = '解の公式に a, b, c を代入します。';
      body = `解の公式に \\(a=${a},\\ b=${b},\\ c=${c}\\) を代入すると、\\(${fp.subst}=\\frac{${-b}\\pm${fp.rD}}{${fp.den}}\\) です。+ と − に分けて計算すると、\\(${fp.split}\\) です。よって \\(x=${answerLatex}\\) です。`;
    } else {
      const k = -c, sa = Math.sqrt(a);
      howTo = a === 1 ? '数の項を右辺へ移項してから、両辺の平方根を考えます。' : '数の項を右辺へ移項し、x² の係数でわってから、両辺の平方根を考えます。';
      body = a === 1
        ? `数の項を右辺へ移項すると \\(x^2=${k}\\) になるので、両辺の平方根を考えて \\(x=${answerLatex}\\) です。`
        : `数の項を右辺へ移項すると \\(${a}x^2=${k}\\) です。両辺を ${a} でわって \\(x^2=\\frac{${k}}{${a}}\\) にし、両辺の平方根を考えると \\(x=\\pm\\sqrt{\\frac{${k}}{${a}}}\\) です。${Number.isInteger(sa) ? `\\(\\sqrt{\\frac{${k}}{${a}}}=\\frac{\\sqrt{${k}}}{\\sqrt{${a}}}=\\frac{\\sqrt{${k}}}{${sa}}\\) なので、` : ''}\\(x=${answerLatex}\\) です。`;
    }
    const full = `【解き方】${howTo}${body}元の方程式へ代入して、左辺と右辺が一致することを確かめます。`;
    const hintSteps = makeHintSteps(tag, displayEquation, params, a, b, c, answerLatex);
    return { templateId: tag, courseId: COURSE_ID, subskillTag: tag, difficulty, generatedParams: params, seed, fingerprint: `${tag}:${canonical.join('|')}`, promptParts: [{ type: 'text', value: prompt }, { type: 'math', value: displayEquation }], answerSpec: { kind: 'quadraticSurdSet', canonicalValue: canonical, formPolicy: { requireReducedFraction: true, requireExactRadical: true, orderMatters: false } }, answerLatex, answerList, equation: { a, b, c }, eligibleForD2Mix: tag === 'eq3.formula_int' || tag === 'eq3.formula_radical', evidenceYears: tag.startsWith('eq3.formula') ? ['R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08'] : [], misconceptionCodes: ['EQ3-MISSING', 'EQ3-PLUSMINUS', 'EQ3-SIMPLIFY'], hints: [hintSteps[0].text, hintSteps[1].text, full], hintSteps, workedSolution: full, generatorConstraints: { realRootsOnly: true }, provenance: 'Original generated problem structure; no past-exam text or figures.' };
  }
  function buildSession(sessionSeed, overrides) { const used = new Set(); return SLOT_PLAN.map(([tag, difficulty], index) => { const forced = overrides && overrides[index]; const useTag = forced || tag; for (let retry = 0; retry < 50; retry++) { const p = makeProblem(useTag, difficulty, hash32(`${sessionSeed}|normal|${index}`), retry); if (!used.has(p.fingerprint)) { used.add(p.fingerprint); return p; } } throw new Error('問題生成に失敗しました。'); }); }
  window.QuadraticQuestions = { COURSE_ID, RNG_VERSION, SLOT_PLAN, buildSession, makeProblem, hash32, rat, fmtSurd };
}());
