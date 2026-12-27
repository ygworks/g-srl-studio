/* g-srl-studio 화면 동작. 미션지 문장은 engine.js가 만듭니다. */
(() => {
  'use strict';
  const E = window.GSRL_ENGINE;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ── 자료 읽기: <script>로 불러와서 파일을 더블클릭해 열어도(file://) 됩니다 ─────
  let CAT = null;
  let TYPES = {};
  const DATA = {};
  const loading = {};
  window.GSRL_CATALOG = (x) => { CAT = x; };
  window.GSRL_UNITS = ([, d]) => { Object.assign(DATA, d); };
  function script(src) {
    return loading[src] || (loading[src] = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => { delete loading[src]; s.remove(); no(new Error(src)); };
      document.head.append(s);
    }));
  }
  const need = (uid) => (DATA[uid] ? Promise.resolve() : script(`data/units/${CAT.units[uid][4]}.js?v=${CAT.built}`));

  // ── 이 컴퓨터에만 남는 기억 (막혀 있으면 기억하지 않고 계속) ─────
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('gsrl.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('gsrl.' + k, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 그대로 */ } },
  };

  const GRADES = [3, 4, 5, 6];
  const st = { g: 3, s: '국어', b: null, cur: null, opt: { time: 't40', questions: 5, mode: null, level: 'base' }, tab: 'read' };
  let cart = store.get('cart', []);
  let edits = store.get('edits', {});

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 2400);
  }

  // ── 고르기 ─────────────────────────────────────────────
  const bookKey = (b) => `${b.p}|${b.a}`;
  const bookName = (b) => (b.a && b.a !== '교육부' ? `${b.p} (${b.a})` : `${b.p} 교과서`);
  const booksHere = () => CAT.books.filter((b) => b.g === st.g && b.s === st.s);
  const book = () => booksHere().find((b) => bookKey(b) === st.b) || null;
  const subjectsOf = (g) => [...new Set(Object.values(CAT.units).filter((u) => u[1] === g).map((u) => u[0]))];
  const SUBJ = ['국어', '수학', '사회', '과학', '영어', '도덕', '실과', '음악', '미술', '체육'];

  /** 지금 고른 교과서의 단원 [uid, 학기, 번호, 이름] */
  function unitsHere() {
    const b = book();
    if (b) return b.u;
    // 교과서를 정하지 않으면 아이스크림미디어 차례를 쓰되 번호·작은 단원은 숨김 (그 교과서에는 모든 공통 단원이 들어 있음)
    const ice = booksHere().find((x) => x.p === '아이스크림미디어');
    const rows = ice ? ice.u.map((x) => [x[0], x[1], null, CAT.units[x[0]][3]]) : [];
    const has = new Set(rows.map((x) => x[0]));
    const rest = Object.entries(CAT.units).filter(([uid, u]) => !uid.startsWith('P|') && !has.has(uid) && u[0] === st.s && u[1] === st.g).map(([uid, u]) => [uid, u[2], null, u[3]]);
    return [...rows, ...rest].sort((a, b) => a[1] - b[1]);
  }
  // 찾기: 대표 이름에 더해 교과서마다 다른 단원 이름과 작은 단원 이름도 봄. 둥근 따옴표는 곧은 따옴표로
  const norm = (s) => String(s).toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, '');
  let NAMES = null;
  const rowText = (x) => x[3] + (x[4] || []).join(' ');
  function findText(uid) {
    if (!NAMES) { NAMES = {}; for (const b of CAT.books) for (const x of b.u) NAMES[x[0]] = (NAMES[x[0]] || '') + ' ' + rowText(x); }
    const u = CAT.units[uid];
    return norm(u[3] + u[0] + (u[1] ? `${u[1]}학년` : '') + (NAMES[uid] || ''));
  }

  const seg = (items, on) => items.map(([v, t, off]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === on}"${off ? ' disabled' : ''}>${esc(t)}</button>`).join('');

  function drawPick() {
    $('grades').innerHTML = seg(GRADES.map((g) => [g, `${g}학년`]), st.g);
    const subs = SUBJ.filter((s) => subjectsOf(st.g).includes(s));
    if (!subs.includes(st.s)) { st.s = subs[0]; st.b = null; }
    $('subjects').innerHTML = seg(subs.map((s) => [s, s]), st.s);
    const bs = booksHere();
    // st.b: null = 아직 안 고름, '' = '교과서 정하지 않기'를 고름
    const common = !(bs.length === 1 && bs[0].p === '국정');
    const okBook = (k) => (k === '' ? common : bs.some((b) => bookKey(b) === k));
    if (!okBook(st.b)) {
      const last = store.get('pub', {})[st.s];
      st.b = okBook(last) ? last : bs[0] ? bookKey(bs[0]) : '';
    }
    $('book').innerHTML = bs.map((b) => `<option value="${esc(bookKey(b))}">${esc(bookName(b))}</option>`).join('')
      + (common ? '<option value="">교과서 정하지 않기 (공통)</option>' : '');
    $('book').value = st.b;
    const types = new Set(unitsHere().flatMap((x) => CAT.units[x[0]][5].map((m) => m[0])));
    const keep = $('f-type').value;
    $('f-type').innerHTML = '<option value="">모든 유형</option>' + CAT.types.filter((t) => types.has(t.id) || $('q').value.trim()).map((t) => `<option value="${t.id}">${esc(t.short_name)}</option>`).join('');
    $('f-type').value = [...$('f-type').options].some((o) => o.value === keep) ? keep : '';
  }

  // ── 단원 목록 ───────────────────────────────────────────
  const inCart = (uid, t, b) => cart.some((x) => x.uid === uid && x.t === t && x.b === b);
  function missionRow(uid, m, b) {
    const t = TYPES[m[0]];
    const on = st.cur && st.cur.uid === uid && st.cur.t === m[0] && st.cur.b === b;
    const has = inCart(uid, m[0], b);
    return `<li class="mi" data-uid="${esc(uid)}" data-t="${t.id}" data-b="${esc(b)}"${on ? ' data-on' : ''}>
      <button type="button" class="open"><span class="ic" aria-hidden="true">${t.icon}</span><span class="nm">${esc(t.short_name)}${m[1] === 'g' ? '<small>모둠</small>' : ''}</span><span class="ds">${esc(m[2])}</span></button>
      <button type="button" class="add" aria-pressed="${has}" aria-label="${esc(t.short_name)} ${has ? '빼기' : '담기'}" title="${has ? '빼기' : '담기'}">${has ? '✓' : '＋'}</button></li>`;
  }
  const unitName = (s) => String(s).replace(' › ', ': ');
  function unitCard([uid, , no, name, subs], ms, open, b, where) {
    return `<details class="unit"${open ? ' open' : ''}><summary>${no ? `<span class="no">${no}단원</span>` : ''}<span>${esc(unitName(name))}${where ? ` <small style="font-weight:500;color:var(--sub)">${esc(where)}</small>` : ''}${subs ? `<small class="subs">${subs.map(esc).join(' / ')}</small>` : ''}</span><span class="n">${ms.length}개</span></summary><ul>${ms.map((m) => missionRow(uid, m, b)).join('')}</ul></details>`;
  }

  const LIMIT = 60;
  function drawUnits() {
    const q = norm($('q').value.trim());
    const ft = $('f-type').value;
    const fm = $('f-mode').value;
    const ok = (m) => (!ft || m[0] === ft) && (!fm || m[1] === fm);
    const box = $('units');
    if (q) {
      // 모든 학년·교과서에서 찾기. 같은 단원은 한 번만
      const hits = [];
      for (const [uid, u] of Object.entries(CAT.units)) {
        const inUnit = findText(uid).includes(q);
        const ms = u[5].filter((m) => ok(m) && (inUnit || norm(m[2] + TYPES[m[0]].short_name).includes(q)));
        if (!ms.length) continue;
        const bs = CAT.books.filter((b) => b.g === u[1] && b.s === u[0] && b.u.some((x) => x[0] === uid));
        const named = (x) => norm(rowText(x.u.find((y) => y[0] === uid))).includes(q);
        const b = bs.find((x) => bookKey(x) === st.b && named(x)) || bs.find(named) || bs.find((x) => bookKey(x) === st.b) || bs[0];
        const row = b ? b.u.find((x) => x[0] === uid) : [uid, u[2], null, u[3]];
        hits.push({ uid, u, ms, row, b, near: (u[1] === st.g ? 2 : 0) + (u[0] === st.s ? 1 : 0) + (inUnit ? 4 : 0) });
      }
      hits.sort((a, b) => b.near - a.near);
      const show = hits.slice(0, LIMIT);
      $('count').textContent = hits.length ? `모든 학년에서 단원 ${hits.length}개를 찾았어요.${hits.length > LIMIT ? ` 앞의 ${LIMIT}개만 보여요. 낱말을 더 써 보세요.` : ''}` : '';
      box.innerHTML = show.map((h, i) => unitCard(h.row, h.ms, i < 3, h.b ? bookKey(h.b) : '', `${h.u[1] ? h.u[1] + '학년 ' : ''}${h.u[0]}${h.b ? ' ' + h.b.p : ''}`)).join('')
        || '<p class="none">찾는 말이 들어간 단원이 없어요. 짧은 낱말로 다시 찾아보세요. 예: 분수, 날씨, 인사</p>';
      return;
    }
    const list = unitsHere().map((x) => [x, CAT.units[x[0]][5].filter(ok)]).filter(([, ms]) => ms.length);
    const total = list.reduce((n, [, ms]) => n + ms.length, 0);
    // 교과서를 바꿔도 목록이 그대로면 고장으로 보이므로 까닭을 알림
    const bs = booksHere();
    const sig = (x) => JSON.stringify(x.u.map((u) => u.slice(1)));
    const same = st.b && bs.length > 1 && bs.every((x) => sig(x) === sig(bs[0]));
    $('count').textContent = total ? `단원 ${list.length}개, 미션 ${total}개${same ? `. 이 학년 ${st.s} 교과서는 출판사가 달라도 단원 이름과 차례가 같아요.` : ''}` : '';
    let sem = null;
    const curIn = st.cur && list.some(([x]) => x[0] === st.cur.uid);
    box.innerHTML = list.map(([x, ms], i) => {
      const head = x[1] !== sem && st.g ? `<h2 class="sem">${(sem = x[1])}학기</h2>` : '';
      return head + unitCard(x, ms, curIn ? x[0] === st.cur.uid : i === 0, st.b);
    }).join('') || '<p class="none">고른 조건에 맞는 미션이 없어요. 유형이나 활동 방식을 "모두"로 바꿔 보세요.</p>';
  }

  // ── 미션지 ─────────────────────────────────────────────
  const keyOf = (x) => `${x.uid}__${x.t}`;
  function build(x) {
    const [subject, grade, sem, title] = CAT.units[x.uid];
    const b = CAT.books.find((y) => y.g === grade && y.s === subject && bookKey(y) === x.b);
    const row = b && b.u.find((y) => y[0] === x.uid);
    const m = CAT.units[x.uid][5].find((y) => y[0] === x.t);
    const d = DATA[x.uid];
    return {
      id: keyOf(x), unit: { uid: x.uid, subject, grade, sem, title: row ? row[3] : title }, card: d.card, type: TYPES[x.t], content: d.missions[x.t] || null,
      mode: m[1] === 'g' ? 'group' : 'individual', book: row ? { publisher: b.p, author: b.a, sem: row[1], no: row[2], unit: row[3] } : null,
    };
  }
  const optOf = (x) => Object.assign({}, x.o, { edits: edits[keyOf(x)] });

  function inline(s) {
    return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*0-9A-Za-z가-힣)])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  }
  /** 작은 마크다운 보기: 들여쓴 목록까지 */
  function md(text) {
    let html = '';
    const stack = []; // {indent, tag}
    const closeTo = (n) => { while (stack.length > n) html += `</li></${stack.pop().tag}>`; };
    let code = false;
    for (const raw of text.replace(/<!--[\s\S]*?-->\n?/g, '').split('\n')) {
      if (raw.startsWith('```')) { closeTo(0); html += code ? '</code></pre>' : '<pre><code>'; code = !code; continue; }
      if (code) { html += esc(raw) + '\n'; continue; }
      const li = raw.match(/^(\s*)(?:([*-])|(\d+)\.)\s+(.*)$/);
      if (li) {
        const indent = li[1].length;
        const tag = li[2] ? 'ul' : 'ol';
        while (stack.length && stack.at(-1).indent > indent) html += `</li></${stack.pop().tag}>`;
        const top = stack.at(-1);
        if (top && top.indent === indent && top.tag === tag) html += '</li>';
        else {
          if (top && top.indent === indent) html += `</li></${stack.pop().tag}>`;
          html += tag === 'ol' ? `<ol start="${li[3]}">` : '<ul>';
          stack.push({ indent, tag });
        }
        html += `<li>${inline(li[4])}`;
        continue;
      }
      if (!raw.trim()) continue; // 빈 줄은 목록을 끊지 않음 (제목이 나오면 끊김)
      closeTo(0);
      const h = raw.match(/^(#{1,3})\s+(.*)$/);
      if (h) html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
      else if (raw.startsWith('> ')) html += `<blockquote>${inline(raw.slice(2))}</blockquote>`;
      else html += `<p>${inline(raw)}</p>`;
    }
    closeTo(0);
    return html;
  }

  function drawView(keepScroll) {
    const x = st.cur;
    $('view').hidden = !x;
    $('empty').hidden = !!x;
    document.body.classList.toggle('viewing', !!x);
    if (!x) return;
    const m = build(x);
    x.o = Object.assign({}, st.opt, { mode: st.opt.mode || m.mode });
    const text = E.render(m, optOf(x));
    const b = m.book;
    $('v-title').textContent = `${m.type.icon} ${(edits[m.id] && edits[m.id].title) || (m.content ? m.content.title : E.compose(m.unit, m.card, m.type).title)}`;
    $('v-sub').textContent = [m.unit.grade ? `${m.unit.grade}학년 ${m.unit.subject}` : m.unit.subject, b ? (b.publisher === '국정' ? '국정 교과서' : `${b.publisher} (${b.author})`) : '', unitName(m.unit.title)].filter(Boolean).join(' · ');
    const o = x.o;
    const T = E.TIMES[o.time];
    const seat = {
      time: Object.entries(E.TIMES).map(([k, v]) => [k, v.label]),
      questions: [3, 5, 7].map((n) => [n, `${n}개`, !T.questions.includes(n)]),
      mode: [['individual', '혼자'], ['group', '모둠']],
      level: Object.entries(E.LEVELS),
    };
    document.querySelectorAll('[data-opt]').forEach((d) => { d.innerHTML = seg(seat[d.dataset.opt], o[d.dataset.opt]); });
    const has = inCart(x.uid, x.t, x.b);
    $('v-cart').setAttribute('aria-pressed', has);
    $('v-cart').textContent = has ? '담음' : '담기';
    $('p-read').innerHTML = md(text);
    $('p-raw').textContent = text;
    $('p-teach').innerHTML = teach(m, o);
    if (!keepScroll) { drawEdit(m); $('view').scrollTop = 0; }
    x.text = text;
    x.file = E.fileName(m, optOf(x));
    hash();
  }

  function teach(m, o) {
    const T = E.TIMES[o.time];
    const c = m.content || E.compose(m.unit, m.card, m.type);
    const list = (a) => `<ul>${a.map((y) => `<li>${esc(y)}</li>`).join('')}</ul>`;
    return `<h2 style="margin-top:0">핵심 개념</h2><p>${esc(m.card.key_concepts.join(', '))}</p>
      <h2>학생이 자주 하는 오해</h2><table><thead><tr><th>틀린 생각</th><th>바른 생각</th></tr></thead><tbody>${m.card.misconceptions.map((y) => `<tr><td>${esc(y.wrong)}<br><span style="color:var(--sub)">예: ${esc(y.example)}</span></td><td>${esc(y.correct)}</td></tr>`).join('')}</tbody></table>
      <h2>질문마다 볼 점</h2><dl>${E.pickQuestions(c.questions, o.questions).map((q, i) => `<dt>${i + 1}. ${esc(q.label)}</dt><dd>${esc(q.pass)}</dd>`).join('')}</dl>
      <h2>이해했다고 볼 기준</h2>${list(m.card.pass_criteria)}
      <h2>${T.label} 수업 흐름</h2>${list([`시작 ${T.min[0]}분: 오늘 배운 내용을 짧게 되짚고 파일을 나눠 줍니다.`, `AI와 활동 ${T.min[1]}분: 질문에 답하고 작품을 만들어 ${T.revisions}번까지 고칩니다.`, `나누기 ${T.min[2]}분: 완성 기록을 내고 서로의 작품을 봅니다.`])}
      <h2>나누어 하는 일</h2>${list([`학생이 할 일: ${m.type.human}`, `AI가 할 일: ${m.type.ai}`])}`;
  }

  // ── 내용 고치기 ──────────────────────────────────────────
  const ROLE = { recall: '경험 질문', concept: '개념 질문', trap: '친구 생각 질문', surprise: '깜짝 미션 질문', solve: '직접 해 보기 질문', compare: '견주기 질문' };
  function drawEdit(m) {
    const c = m.content || E.compose(m.unit, m.card, m.type);
    const e = edits[m.id] || {};
    const f = (k, label, v, area) => `<label>${label}${area ? `<textarea data-e="${k}">${esc(v)}</textarea>` : `<input data-e="${k}" value="${esc(v)}">`}</label>`;
    $('p-edit').innerHTML = `<p class="hint">고치면 미션지에 바로 들어갑니다. 고친 내용은 이 컴퓨터에만 남습니다.</p>
      ${f('title', '제목', e.title || c.title)}${f('today_topic', '오늘의 주제', e.today_topic || c.today_topic, 1)}
      ${f('key_words', '핵심 낱말 (쉼표로 나누기)', e.key_words || c.key_words.join(', '))}${f('surprise', '깜짝 미션', e.surprise || c.surprise, 1)}
      ${E.pickQuestions(c.questions, st.cur.o.questions).map((q, i) => f(`ask.${q.role}`, `${i + 1}번 ${ROLE[q.role]}`, (e.ask && e.ask[q.role]) || q.ask, 1)).join('')}
      <button type="button" class="btn" id="e-reset">처음 내용으로 되돌리기</button>`;
  }
  $('p-edit').addEventListener('input', (ev) => {
    const k = ev.target.dataset.e;
    if (!k) return;
    const id = keyOf(st.cur);
    const e = edits[id] || (edits[id] = {});
    if (k.startsWith('ask.')) (e.ask || (e.ask = {}))[k.slice(4)] = ev.target.value;
    else e[k] = ev.target.value;
    store.set('edits', edits);
    drawView(true);
  });
  $('p-edit').addEventListener('click', (ev) => {
    if (ev.target.id !== 'e-reset') return;
    delete edits[keyOf(st.cur)];
    store.set('edits', edits);
    drawView();
    toast('처음 내용으로 되돌렸어요.');
  });

  // ── 열기, 주소 ──────────────────────────────────────────
  async function open(uid, t, b, opt) {
    try { await need(uid); } catch { toast('자료 파일을 읽지 못했어요. data 폴더가 함께 있는지 확인해 주세요.'); return; }
    st.cur = { uid, t, b };
    st.opt.mode = null; // 활동 방식은 미션마다 알맞은 것으로 시작
    if (opt) Object.assign(st.opt, opt);
    document.querySelectorAll('.mi').forEach((li) => li.toggleAttribute('data-on', li.dataset.uid === uid && li.dataset.t === t && li.dataset.b === b));
    drawView();
  }
  function close() {
    st.cur = null;
    document.querySelectorAll('.mi[data-on]').forEach((li) => li.removeAttribute('data-on'));
    drawView();
    hash();
  }
  function hash() {
    const p = new URLSearchParams({ g: st.g, s: st.s, b: st.b });
    if (st.cur) {
      p.set('m', keyOf(st.cur));
      if (st.cur.b !== st.b) p.set('b', st.cur.b);
      const o = st.cur.o;
      if (o) { p.set('t', o.time); p.set('q', o.questions); p.set('d', o.mode); p.set('l', o.level); }
    }
    try { history.replaceState(null, '', '#' + p); } catch { /* 주소를 못 바꿔도 괜찮음 */ }
    store.set('last', { g: st.g, s: st.s, b: st.b });
  }
  async function fromHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const [uid, t] = (p.get('m') || '').split('__');
    const u = CAT.units[uid];
    if (u) { st.g = u[1]; st.s = u[0]; } else if (p.has('g')) { st.g = GRADES.includes(+p.get('g')) ? +p.get('g') : 3; st.s = p.get('s') || st.s; }
    if (p.has('b')) st.b = p.get('b');
    drawPick();
    if (u && u[5].some((m) => m[0] === t)) {
      const o = {};
      if (E.TIMES[p.get('t')]) o.time = p.get('t');
      if ([3, 5, 7].includes(+p.get('q')) && E.TIMES[o.time || 't40'].questions.includes(+p.get('q'))) o.questions = +p.get('q');
      if (['individual', 'group'].includes(p.get('d'))) o.mode = p.get('d');
      if (E.LEVELS[p.get('l')]) o.level = p.get('l');
      await open(uid, t, st.b, o);
    }
    drawUnits();
  }

  // ── 받기: .md 한 장, 여러 장은 .zip ─────────────────────
  function save(name, data, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  function zip(files) {
    const enc = new TextEncoder();
    const parts = [];
    const dir = [];
    let at = 0;
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    for (const [name, text] of files) {
      const n = enc.encode(name);
      const d = enc.encode(text);
      let crc = 0xffffffff;
      for (const x of d) crc = CRC[(crc ^ x) & 255] ^ (crc >>> 8);
      crc = (crc ^ 0xffffffff) >>> 0;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, d.length, 4], [22, d.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([p, v, s]) => (s === 4 ? h.setUint32(p, v, true) : h.setUint16(p, v, true)));
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, d.length, 4], [24, d.length, 4], [28, n.length, 2], [42, at, 4]].forEach(([p, v, s]) => (s === 4 ? c.setUint32(p, v, true) : c.setUint16(p, v, true)));
      parts.push(h.buffer, n, d);
      dir.push(c.buffer, n);
      at += 30 + n.length + d.length;
    }
    const size = dir.reduce((a, x) => a + x.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, at, 4]].forEach(([p, v, s]) => (s === 4 ? end.setUint32(p, v, true) : end.setUint16(p, v, true)));
    return new Blob([...parts, ...dir, end.buffer], { type: 'application/zip' });
  }
  async function saveZip(name, items) {
    try { await Promise.all([...new Set(items.map((x) => CAT.units[x.uid][4]))].map((s) => need(items.find((x) => CAT.units[x.uid][4] === s).uid))); } catch { toast('자료 파일을 읽지 못했어요.'); return; }
    const used = {};
    const files = items.map((x) => {
      const m = build(x);
      const o = Object.assign({}, x.o || Object.assign({}, st.opt, { mode: null }), { edits: edits[keyOf(x)] });
      let f = E.fileName(m, o);
      if (m.book && m.book.no) f = `${m.book.sem}학기_${String(m.book.no).padStart(2, '0')}단원_${f}`;
      used[f] = (used[f] || 0) + 1;
      return [used[f] > 1 ? f.replace(/\.md$/, `_${used[f]}.md`) : f, E.render(m, o)];
    });
    save(name, zip(files), 'application/zip');
    toast(`미션지 ${files.length}개를 받았어요.`);
  }
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea');
      t.value = text;
      document.body.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      if (!ok) { toast('복사하지 못했어요. 원문 탭에서 직접 골라 복사해 주세요.'); return; }
    }
    toast(msg);
  }

  // ── 담은 미션 ──────────────────────────────────────────
  function toggleCart(uid, t, b, o) {
    if (inCart(uid, t, b)) cart = cart.filter((x) => !(x.uid === uid && x.t === t && x.b === b));
    else cart.push({ uid, t, b, o: o || null });
    store.set('cart', cart);
    drawCart();
    drawUnitsKeep();
    if (st.cur) drawView(true);
  }
  function drawUnitsKeep() {
    document.querySelectorAll('.mi').forEach((li) => {
      const has = inCart(li.dataset.uid, li.dataset.t, li.dataset.b);
      const a = li.querySelector('.add');
      a.setAttribute('aria-pressed', has);
      a.textContent = has ? '✓' : '＋';
      a.title = has ? '빼기' : '담기';
      a.setAttribute('aria-label', `${TYPES[li.dataset.t].short_name} ${a.title}`);
    });
  }
  function drawCart() {
    cart = cart.filter((x) => CAT.units[x.uid] && CAT.units[x.uid][5].some((m) => m[0] === x.t));
    $('cart-n').textContent = cart.length;
    $('cart-zip').disabled = $('cart-clear').disabled = !cart.length;
    $('cart-list').innerHTML = cart.map((x, i) => {
      const u = CAT.units[x.uid];
      return `<div class="c-row"><div><strong>${esc(unitName(u[3]))} · ${esc(TYPES[x.t].short_name)}</strong><p>${u[1] ? u[1] + '학년 ' : ''}${esc(u[0])}${x.b ? ' · ' + esc(x.b.split('|')[0]) : ''}${x.o ? ` · ${E.TIMES[x.o.time].label}, 질문 ${x.o.questions}개` : ''}</p></div><button type="button" class="btn" data-del="${i}">빼기</button></div>`;
    }).join('') || '<p class="none">아직 담은 미션이 없어요. 목록에서 ＋를 누르면 여기에 모입니다.</p>';
  }

  function drawTypes() {
    const fam = {};
    CAT.types.forEach((t) => (fam[t.family] || (fam[t.family] = [])).push(t));
    $('types-list').innerHTML = `<p style="color:var(--sub)">모두 ${CAT.types.length}가지입니다. 누르면 지금 교과서에서 그 유형만 보여 줍니다.</p>`
      + Object.entries(fam).map(([f, ts]) => `<h3 class="t-fam">${esc(f)}</h3>${ts.map((t) => `<button type="button" class="t-row" data-t="${t.id}"><span aria-hidden="true">${t.icon}</span><b>${esc(t.short_name)}</b><span>${esc(t.output)}. ${esc(t.subjects.join(', '))}</span></button>`).join('')}`).join('');
  }

  // ── 누르기 ─────────────────────────────────────────────
  function bind() {
    const pickSeg = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b && !b.disabled) { fn(b.dataset.v); $(id).querySelector('[aria-pressed="true"]')?.focus(); } });
    const move = () => { $('q').value = ''; $('f-type').value = ''; $('f-mode').value = ''; drawPick(); if (st.cur) close(); drawUnits(); hash(); };
    pickSeg('grades', (v) => { st.g = +v; move(); });
    pickSeg('subjects', (v) => { if (v !== st.s) st.b = null; st.s = v; move(); });
    $('book').addEventListener('change', (e) => {
      st.b = e.target.value;
      const pub = store.get('pub', {});
      pub[st.s] = st.b;
      store.set('pub', pub);
      move();
    });
    let wait;
    $('q').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { drawPick(); drawUnits(); }, 140); });
    $('f-type').addEventListener('change', drawUnits);
    $('f-mode').addEventListener('change', drawUnits);
    $('units').addEventListener('click', (e) => {
      const li = e.target.closest('.mi');
      if (!li) return;
      const { uid, t, b } = li.dataset;
      if (e.target.closest('.add')) toggleCart(uid, t, b, Object.assign({}, st.opt, { mode: null })); // 담을 때의 수업 시간·질문 수로 남김
      else if (e.target.closest('.open')) open(uid, t, b);
    });
    document.querySelectorAll('[data-opt]').forEach((d) => d.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b || b.disabled) return;
      const k = d.dataset.opt;
      st.opt[k] = k === 'questions' ? +b.dataset.v : b.dataset.v;
      if (!E.TIMES[st.opt.time].questions.includes(st.opt.questions)) st.opt.questions = 5;
      drawView(true);
      if (k === 'questions' || k === 'time') drawEdit(build(st.cur));
      const c = cart.find((x) => x.uid === st.cur.uid && x.t === st.cur.t && x.b === st.cur.b);
      if (c) { c.o = Object.assign({}, st.cur.o); store.set('cart', cart); drawCart(); }
      d.querySelector('[aria-pressed="true"]')?.focus();
    }));
    const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
    const show = (t) => tabs.forEach((x) => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t));
      t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; show(n); n.focus(); } });
    });
    $('v-close').addEventListener('click', close);
    $('v-down').addEventListener('click', () => { save(st.cur.file, st.cur.text, 'text/markdown;charset=utf-8'); toast('미션지를 받았어요.'); });
    $('v-copy').addEventListener('click', () => copy(st.cur.text, '미션지 전체를 복사했어요.'));
    $('v-link').addEventListener('click', () => copy(location.href, location.protocol === 'file:' ? '이 컴퓨터에서만 열리는 주소를 복사했어요.' : '이 미션이 열리는 주소를 복사했어요.'));
    $('v-cart').addEventListener('click', () => toggleCart(st.cur.uid, st.cur.t, st.cur.b, Object.assign({}, st.cur.o)));
    $('book-zip').addEventListener('click', () => {
      const b = book();
      const items = unitsHere().flatMap((x) => CAT.units[x[0]][5].map((m) => ({ uid: x[0], t: m[0], b: st.b })));
      saveZip(`${st.g ? st.g + '학년_' : ''}${st.s}_${b ? b.p : '공통'}_미션지.zip`, items);
    });
    $('cart-list').addEventListener('click', (e) => { const i = e.target.dataset.del; if (i !== undefined) { const x = cart[+i]; toggleCart(x.uid, x.t, x.b); } });
    $('cart-clear').addEventListener('click', () => { cart = []; store.set('cart', cart); drawCart(); drawUnitsKeep(); if (st.cur) drawView(true); });
    $('cart-zip').addEventListener('click', () => saveZip('담은_미션지.zip', cart));
    $('types-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      $('d-types').close();
      $('q').value = '';
      drawPick();
      $('f-type').value = b.dataset.t;
      if ($('f-type').value !== b.dataset.t) { $('f-type').value = ''; toast(`지금 교과서에는 '${TYPES[b.dataset.t].short_name}' 활동이 없어요.`); }
      drawUnits();
    });
    for (const [btn, dlg] of [['open-cart', 'd-cart'], ['open-types', 'd-types'], ['open-guide', 'd-guide']]) $(btn).addEventListener('click', () => $(dlg).showModal());
    document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }));
    window.addEventListener('hashchange', fromHash);
    // 글을 쓰거나 고르는 칸에서 누른 Esc는 그 칸의 일(검색어 지우기 등)만 하게 둠
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.cur && !document.querySelector('dialog[open]') && !e.target.closest('input, textarea, select')) close(); });
    const themes = [['', '자동'], ['light', '밝게'], ['dark', '어둡게']];
    let th = Math.max(0, themes.findIndex((x) => x[0] === store.get('theme', '')));
    const paint = () => { document.documentElement.dataset.theme = themes[th][0]; $('theme').textContent = themes[th][1]; };
    $('theme').addEventListener('click', () => { th = (th + 1) % 3; store.set('theme', themes[th][0]); paint(); });
    paint();
  }

  script('data/catalog.js').then(() => {
    TYPES = Object.fromEntries(CAT.types.map((t) => [t.id, t]));
    Object.assign(st, store.get('last', {}));
    if (!GRADES.includes(st.g)) st.g = 3;
    $('built').textContent = `자료를 만든 날: ${CAT.built}. 단원 ${Object.keys(CAT.units).length}개, 활동 유형 ${CAT.types.length}가지.`;
    drawTypes();
    drawCart();
    bind();
    fromHash();
  }).catch((e) => {
    console.error(e);
    $('units').innerHTML = '<p class="none">자료 파일(data/catalog.js)을 읽지 못했어요. 압축을 풀었다면 app 폴더와 data 폴더가 g-srl-studio.html 옆에 함께 있는지 확인해 주세요.</p>';
  });
})();
