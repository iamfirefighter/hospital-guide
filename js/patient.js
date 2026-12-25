// 환자 탭. 산모와 질병/외상 모두 사용자가 준 지원요청 서식의 차례를 따른다. 이름·생년월일·거주지는 두지 않는다
(function (root) {
  const L = typeof module !== 'undefined' ? require('./logic.js') : root.L;
  const YN = ['있음', '없음'], DID = ['함', '안 함'], LV = ['1', '2', '3', '4', '5'];
  // 칸: [이름, 종류, 고를 것 또는 보기 글, 덧붙이는 글의 보기]  t = 글, c = 고르기, m = 고르고 덧붙이기
  const F = {
    ktas: ['pre-KTAS', 'c', LV], ktasgo: ['pre-KTAS 현장출발', 'c', LV], ktasmv: ['pre-KTAS 이송 중', 'c', LV], age: ['나이', 't', '예) 34세, 8개월'], sex: ['성별', 'c', ['남', '여']], cc: ['주증상', 't', '예) 가슴 통증 30분 전부터'],
    avpu: ['의식', 'm', ['명료(A)', '말에 반응(V)', '통증에 반응(P)', '무반응(U)'], '예) GCS 14'], detail: ['증상 상세기술', 't', '예) 언제부터, 어떻게 아픈지'], hx: ['현병력·기저질환·복용 약', 't', '예) 고혈압, 아스피린'], fu: ['다니는 병원(F/U)', 't', ''],
    guard: ['보호자', 'm', YN, '관계 예) 배우자'], calltime: ['119 접수 시각', 't', '예) 18시 40분이면 1840'], care: ['구급대원 처치', 't', '예) 산소 투여, 경추 고정'], tel: ['구급대 연락처', 't', '구급차 공용 전화'],
    week: ['임신 주수', 't', '예) 312 → 31주 2일'], labor: ['진통 유무', 'm', YN, '간격 예) 5분'], onset: ['onset(발병 시각)', 't', '예) 17시 30분이면 1730'], rom: ['양수 파막 유무/양', 'm', YN, '양'], bleed: ['출혈 유무/양', 'm', YN, '양'],
    tpal: ['산과력(만삭-조산-유산-생존자녀)', 't', '예) 1011 → 1-0-1-1'], para: ['초산모/경산모', 'c', ['초산모', '경산모']], edd: ['분만 예정일', 't', '예) 0214 → 2월 14일'], fetus: ['단태아/다태아', 'c', ['단태아', '다태아']], fwt: ['태아 몸무게', 't', '예) 1.8kg'], fpos: ['태아 위치(태위)', 't', '예) 머리가 아래'],
    pnabn: ['산전검사 이상 여부', 'm', YN, '내용'], us: ['마지막 초음파', 't', ''], npo: ['금식(NPO)', 't', '예) 12시부터'], reason: ['전원 이유 또는 병원선정 요청 사유', 't', ''], where: ['구급대 위치', 't', '예) ○○병원 앞, 구급차 안'], momat: ['현재 산모 위치', 't', '예) 구급차 안 (집 주소는 쓰지 않기)'], nation: ['외국인이면 국적, 보험 여부', 't', ''],
    dnr: ['DNR', 'm', YN, '내용'], md: ['의료지도', 'm', DID, '내용'], far: ['장거리 이송 가능성 고지', 'c', DID], doc: ['진료의뢰서 등', 'm', YN, '내용 (사진은 이름을 가리고 채팅에)'],
  };
  const list = s => s.split(' ');
  const KIND = {   // a = 활력징후 앞, b = 뒤, c = 추가정보
    m: { name: '산모', a: list('ktas age week cc tpal fu hx reason edd'), b: list('fetus fwt fpos pnabn us'), c: list('avpu para guard calltime where onset nation momat labor rom bleed npo'),
      label: { fu: 'F/U 병원', hx: '현병력(복용 중인 약)', avpu: '의식 상태(AVPU)', guard: '보호자 유무 및 관계', calltime: '119 접수 시간' },
      ex: { age: '예) 34세', cc: '예) 배 통증, 5분 간격 진통', fu: '예) ○○여성병원', hx: '예) 임신성 고혈압, 철분제', reason: '예) 조산 위험, 신생아 중환자실 필요', fwt: '예) 1.8kg', pnabn: '예) 임신성 당뇨', us: '예) 12월 20일, 태반 위치 정상', avpu: '예) GCS 15', nation: '예) 베트남, 건강보험 있음', rom: '예) 소량, 맑음', bleed: '예) 소량, 붉은색', labor: '예) 5분 간격' } },
    g: { name: '질병/외상', a: list('ktas ktasgo ktasmv calltime tel age sex avpu cc detail'), b: list('care hx fu guard dnr md far doc'), refuse: '이송거부 의료기관', bst: true,
      label: { ktas: 'pre-KTAS 현장도착', calltime: '신고 시간', tel: '이송구급대 연락처', avpu: '의식 상태', cc: '주증상(CC)', care: '처치 사항', hx: '과거력·수술력', fu: 'F/U 병원' },
      ex: { tel: '예) 구급차 공용 전화', age: '예) 72, 아기는 8개월이라고 쓰기', cc: '예) 왼쪽 팔다리 힘 빠짐', detail: '예) 1시간 전 갑자기 시작, 말이 어눌함', care: '예) 산소 2L, 정맥로 확보, 경추 고정', hx: '예) 고혈압, 당뇨, 2020년 심장 수술', fu: '예) ○○대학교병원 신경과', dnr: '예) 서류 있음', md: '예) 수액 투여 지시받음', doc: '예) 진료의뢰서, CT 사진 (이름은 가리기)' }, tip: '병원 선정이 늦어지면 KTAS와 의식을 다시 확인해 고치세요. 활력징후는 처치 전과 후에 모두 올리세요.' },
  };
  const VITAL = { sys: ['혈압 위', 0, 300], dia: ['혈압 아래', 0, 300], hr: ['맥박', 0, 300], rr: ['호흡', 0, 100], bt: ['체온', 20, 45], sp: ['산소포화도', 0, 100] };
  const kindOf = v => v === 't' || v === 'c' ? 'g' : v;   // 예전에 중증외상·소아로 적은 방
  const EX = { sys: '예) 140', dia: '예) 90', hr: '예) 92', rr: '예) 20', bt: '예) 365 → 36.5', sp: '예) 98', bst: '예) 120' };   // 활력징후 칸의 예시
  const get = (r, k) => k === 'kind' ? kindOf(r.pt?.kind?.v ?? '') : r.pt?.[k]?.v ?? '', label = (kind, k) => KIND[kind]?.label?.[k] ?? F[k][0];
  const split = (v, opts) => { const o = opts.find(x => v === x || v.startsWith(x + ' / ')); return o ? [o, v.slice(o.length + 3)] : ['', v]; }, join = (o, t) => o && t ? `${o} / ${t}` : o || t;
  const vitalText = x => [(x.sys !== undefined || x.dia !== undefined) && `혈압 ${x.sys ?? '?'}/${x.dia ?? '?'}`, x.hr !== undefined && `맥박 ${x.hr}`, x.rr !== undefined && `호흡 ${x.rr}`, x.bt !== undefined && `체온 ${x.bt}℃`, x.sp !== undefined && `산소포화도 ${x.sp}%`, x.memo].filter(Boolean).join(', ');
  // 적은 활력징후를 숫자로. 범위를 벗어나거나 숫자가 아니면 그 칸 이름을 돌려준다
  function readVital(raw) {
    const out = {}; for (const [k, [name, lo, hi]] of Object.entries(VITAL)) { const s = String(raw[k] ?? '').trim().replace(',', '.'); if (!s) continue; const n = Number(s); if (!/^\d+(\.\d+)?$/.test(s) || n < lo || n > hi) return { bad: name }; out[k] = n; }
    const b = String(raw.bst ?? '').trim(); if (b && (!/^\d+$/.test(b) || Number(b) > 1500) && !/^(hi|high|lo|low)$/i.test(b)) return { bad: 'BST' };   // 혈당은 저장소에 따로 칸이 없어 덧붙일 말 앞에 둔다
    const memo = [b && `BST ${b.toUpperCase()}`, String(raw.memo ?? '').trim()].filter(Boolean).join(', ').slice(0, 60); if (memo) out.memo = memo; return Object.keys(out).length ? { ok: out } : { bad: '' };
  }
  // 활력징후 칸에 숫자를 친 뒤의 모양과, 다 쳤으니 다음 칸으로 가도 되는지. 1이나 2로 시작하면 세 자리, 아니면 두 자리. 체온 365는 36.5
  function typed(k, s) {
    if (k === 'bt') { const m = /^([2-4]\d)[.,]?(\d)$/.exec(s); return m ? [`${m[1]}.${m[2]}`, true] : [s, false]; }
    const three = k === 'sp' ? /^1/ : k === 'rr' ? /^$/ : /^[12]/; return [s, k !== 'bst' && /^[1-9]\d+$/.test(s) && s.length >= (three.test(s) ? 3 : 2)];
  }
  // 숫자만 쳐도 되는 칸. 다 쳤으면 다듬은 글을, 아직이면 ''을 돌려준다. 나이는 10~24가 개월일 수도 있어 산모가 아니면 25부터만
  function ready(kind, k, s) {
    let m; if (k === 'calltime' || k === 'onset') return (m = /^([01]\d|2[0-3]):?([0-5]\d)$/.exec(s)) ? `${m[1]}:${m[2]}` : '';
    if (k === 'tpal') return /^\d{4}$/.test(s) ? [...s].join('-') : '';
    if (k === 'edd') return (m = /^(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.exec(s)) ? `${+m[1]}월 ${+m[2]}일` : '';
    if (k === 'week') return (m = /^([1-4]\d)([0-6])$/.exec(s)) ? `${m[1]}주${m[2] === '0' ? '' : ` ${m[2]}일`}` : '';
    if (k === 'age') return /^[1-9]\d$/.test(s) && Number(s) >= (kind === 'm' ? 12 : 25) ? `${s}세` : '';
    return '';
  }
  const DIGITS = ['calltime', 'tpal', 'edd', 'week'], MORE = ['있음', '함'];   // MORE를 고르면 덧붙이는 칸으로, 아니면 다음 칸으로
  const refused = (r, H) => [...new Set(r.log.filter(l => l.result === 'no' && !l.reopened).map(l => l.hid))].map(i => H.find(h => h.id === i)?.name).filter(Boolean);
  const refusedWhy = (r, H) => [...new Set(r.log.filter(l => l.result === 'no' && !l.reopened).map(l => l.hid))].map(i => { const n = H.find(h => h.id === i)?.name, w = L.whyText(r.log.filter(l => l.hid === i && l.result === 'no' && !l.reopened).at(-1)); return n && (w ? `${n}(${w})` : n); }).filter(Boolean);
  function summary(r) {
    const kind = get(r, 'kind'), K = KIND[kind], keys = K ? [...K.a, ...K.b, ...(K.c ?? [])] : [], done = keys.filter(k => get(r, k)), head = ['age', 'sex', 'week'].filter(k => keys.includes(k) && get(r, k)), ktas = keys.filter(k => k.startsWith('ktas')).map(k => get(r, k)).filter(Boolean).join(' → ');
    const last = [...Object.values(r.pt ?? {}), ...(r.vital ?? [])].sort((a, b) => b.at - a.at)[0];
    return { kind, title: [K?.name, ktas && `KTAS ${ktas}`, ...head.map(k => k === 'week' ? `임신 ${get(r, k)}` : get(r, k))].filter(Boolean).join(' · '), rows: done.filter(k => (k !== 'ktas' || kind === 'g') && !head.includes(k)).map(k => [k, label(kind, k), get(r, k)]), empty: keys.filter(k => !get(r, k)).map(k => label(kind, k)), last };
  }

  const NOTE = '환자의 개인정보는 쓰지 마세요.', NOTE2 = '이름, 생년월일, 주민등록번호, 전화번호, 주소는 쓰지 않습니다. 나이와 성별만 적습니다.';
  // el = 화면 조각 만들기, act = 저장, H = 병원
  function panel({ el, act, offline, toast, time, H, self, write }) {
    const wait = new Map(), node = el('div.pt'), body = el('div'), say = el('p.sub', { role: 'status' }), mode = [['적기', true], ['보기', false]].map(([t, on]) => el('button', { onclick: () => { write = on; sig = ''; redraw(); } }, t));
    let room = null, sig = '', built = '', ctl = {}, timer = 0, busy = false, vit = null, vlist = null, auto = null;
    node.append(el('div.warnbox', { role: 'note' }, el('b', {}, NOTE), el('span', {}, NOTE2)), el('div.seg', { role: 'group', 'aria-label': '적기와 보기' }, mode), say, body);
    // 적는 대로 저장한다. 저장되지 않은 것은 wait에 남겨 두고 연결되면 다시 보낸다
    const left = () => [...wait].filter(([, x]) => !x.ok);
    function put(k, v, now) { wait.set(k, { v }); status(); clearTimeout(timer); if (now) flush(); else timer = setTimeout(flush, 1000); }
    async function flush() {
      clearTimeout(timer); const go = left(); if (busy || !go.length || offline()) return; busy = true;
      const ok = await act('pt', Object.fromEntries(go.map(([k, x]) => [k, x.v]))); busy = false;
      if (ok) for (const [k, x] of go) if (wait.get(k) === x) x.ok = Date.now();
      status(); if (ok && left().length) flush();
    }
    function status() { const n = left().length, t = room && summary(room).last; say.textContent = n ? (offline() ? '연결이 끊겨 아직 저장하지 못했습니다. 연결되면 저장합니다.' : '저장하는 중…') : t ? `저장됨 · 마지막으로 적은 때 ${time(t.at)} ${t.by}` : write ? '적는 대로 저장되고 방에 있는 사람 모두에게 보입니다.' : ''; say.classList.toggle('s-calling', n > 0 && offline()); }
    // 칸을 채우면 다음 칸으로. 글 칸이면 자판이 이어지고, 고르는 칸이면 그 자리로 옮긴다
    let spot = {};
    function next(k) {
      const K = KIND[value('kind')], o = [...K.a, 'vit', ...K.b, ...(K.c ?? [])], t = spot[o[o.indexOf(k) + 1]]; if (!t) return document.activeElement?.blur();
      t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    const onEnter = (i, k) => { i.enterKeyHint = 'next'; i.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); setTimeout(() => next(k), 0); }); };
    const value = k => k === 'kind' ? kindOf(wait.get(k)?.v ?? get(room, k)) : wait.get(k)?.v ?? get(room, k);
    function control(kind, k) {
      const [, type, a0, b0] = F[k], ex = KIND[kind].ex?.[k], a = type === 't' ? ex ?? a0 : a0, b = ex ?? b0, name = label(kind, k), box = el('div.q', { 'data-q': k }, el('span.qn', {}, name));
      if (type === 't') { const i = el('input', { maxlength: 200, autocomplete: 'off', placeholder: a, 'aria-label': name, oninput: e => { const v = /^insert(Composition)?Text$/.test(e.inputType) && ready(kind, k, i.value.trim()); if (v) { i.value = v; put(k, v, true); next(k); } else put(k, i.value.trim()); },
        onchange: () => { const n = i.value.trim(); if (k === 'week' && /^\d{1,2}$/.test(n)) i.value = `${n}주`; if (k === 'age' && /^[1-9]\d{0,2}$/.test(n)) i.value = `${n}세`;   // 개월은 직접 쓰게 하므로 숫자만 있으면 나이다
          put(k, i.value.trim(), true); } }); if (DIGITS.includes(k)) i.inputMode = 'numeric'; onEnter(i, k); spot[k] = i; box.append(i); ctl[k] = v => { if (document.activeElement !== i && i.value !== v) i.value = v; }; return box; }
      let cur = ''; const i = type === 'm' && el('input', { maxlength: 150, autocomplete: 'off', placeholder: b, 'aria-label': `${name} 덧붙이기`, oninput: () => put(k, join(cur, i.value.trim())), onchange: () => put(k, join(cur, i.value.trim()), true) });
      const bs = a.map(o => el('button', { onclick: () => { const first = !cur; cur = cur === o ? '' : o; paint(); put(k, join(cur, i ? i.value.trim() : ''), true); if (first) { if (i && MORE.includes(o)) i.focus(); else next(k); } } }, o)), paint = () => bs.forEach((x, n) => x.setAttribute('aria-pressed', String(a[n] === cur)));
      box.append(el('div.opts', { role: 'group', 'aria-label': name }, bs)); if (i) { onEnter(i, k); box.append(i); } spot[k] = bs[0];
      ctl[k] = v => { const [o, t] = split(v, a); if (!i || document.activeElement !== i) { cur = o; paint(); if (i && i.value !== t) i.value = t; } }; return box;
    }
    function vitals(K) {
      const ins = Object.fromEntries(Object.entries(VITAL).map(([k, [n]]) => [k, el('input', { inputmode: 'decimal', maxlength: 5, autocomplete: 'off', placeholder: EX[k], 'aria-label': n, 'data-v': k })])), memo = el('input', { maxlength: 60, autocomplete: 'off', placeholder: K.bst ? '덧붙일 말 예) 처치 전, 처치 후' : '덧붙일 말 예) 혈압이 안 잡힘', 'aria-label': '활력징후 덧붙일 말', 'data-v': 'memo' }), bst = K.bst && el('input', { inputmode: 'numeric', maxlength: 5, autocomplete: 'off', placeholder: EX.bst, 'aria-label': 'BST', 'data-v': 'bst' });
      spot.vit = ins.sys; const row = [...Object.values(ins), bst].filter(Boolean), to = i => { i.focus(); i.select(); };
      row.forEach((i, n) => {
        i.addEventListener('input', e => { if (e.inputType !== 'insertText' && e.inputType !== 'insertCompositionText') return; const [v, end] = typed(i.dataset.v, i.value); if (v !== i.value) i.value = v; if (end && row[n + 1]) to(row[n + 1]); });
        i.addEventListener('keydown', e => { if (e.key === 'Backspace' && !i.value && row[n - 1]) { e.preventDefault(); row[n - 1].focus(); } else if (e.key === 'Enter') { e.preventDefault(); if (row[n + 1]) to(row[n + 1]); else save.click(); } });
      });
      const cell = (t, ...x) => el('label.vc', {}, el('span', {}, t), ...x), save = el('button.go', { onclick: async () => {
        const got = readVital(Object.fromEntries([...Object.entries(ins), ['memo', memo], ...(bst ? [['bst', bst]] : [])].map(([k, i]) => [k, i.value]))); if (!got.ok) return toast(got.bad ? `${got.bad} 숫자를 확인하세요.` : '활력징후를 하나 이상 적으세요.');
        save.disabled = true; const ok = await act('vital', got.ok); save.disabled = false; if (ok) { for (const i of [...Object.values(ins), memo, bst]) if (i) i.value = ''; const n = KIND[value('kind')]?.b[0]; if (n && !value(n)) next('vit'); } else if (ok === false) toast('활력징후를 저장하지 못했습니다. 다시 눌러 주세요.');
      } }, '활력징후 올리기');
      return el('div.vit', {}, el('h2', {}, '활력징후'), el('p.often', {}, '이송지연 시 수시파악 및 보고'), el('p.sub', {}, '숫자만 이어서 치면 다음 칸으로 넘어갑니다.'), el('div.vg', {}, el('div.vc.bp', {}, el('span', {}, '혈압'), el('div', {}, ins.sys, '/', ins.dia)), cell('맥박', ins.hr), cell('호흡', ins.rr), cell('체온', ins.bt), cell('산소포화도', ins.sp), bst && cell('BST(혈당)', bst)), memo, save, vlist = el('ul.log'));
    }
    const vrow = x => el('li', {}, el('b', {}, time(x.at)), ` ${vitalText(x)} `, el('span.sub', {}, x.by), write && x.pid === self().pid && el('button', { onclick: () => act('unvital', x.id) }, '지우기'));
    const autoRows = () => { const K = KIND[value('kind')], no = (K?.refuse ? refusedWhy : refused)(room, H); return [['출동 구급대', room.unit], [K?.refuse ?? '사전 의뢰 기관', no.length ? `${no.length}곳 수용 불가: ${no.join(', ')}` : '아직 없음']]; };
    const table = rows => el('dl.sum', {}, rows.flatMap(([t, v]) => [el('dt', {}, t), el('dd', {}, v)]));
    function redraw() {
      if (!room) return; mode.forEach((b, i) => b.setAttribute('aria-pressed', String(write === !i))); const kind = value('kind'), K = KIND[kind];
      if (write) {
        const want = 'w' + kind; if (built !== want) {
          built = want; ctl = {}; spot = {}; vlist = auto = null;
          body.replaceChildren(el('div.kinds', { role: 'group', 'aria-label': '환자 종류' }, Object.entries(KIND).map(([k, x]) => el('button', { 'aria-pressed': String(k === kind), onclick: () => { put('kind', k, true); redraw(); } }, x.name))),
            ...(K ? [K.tip && el('p.sub', {}, K.tip), el('div.qs', {}, K.a.map(k => control(kind, k))), vit = vitals(K), el('div.qs', {}, K.b.map(k => control(kind, k))), K.c && el('h2', {}, '추가정보(특이사항)'), K.c && el('div.qs', {}, K.c.map(k => control(kind, k))), el('h2', {}, '앱이 저절로 채우는 것'), auto = el('div')].filter(Boolean) : [el('p.sub', {}, '환자 종류를 먼저 고르세요. 모르는 칸은 비워 두면 됩니다.')])); sig = '';
        }
        for (const [k, set] of Object.entries(ctl)) set(value(k));
        const s = JSON.stringify([room.vital, refusedWhy(room, H)]); if (K && s !== sig) { sig = s; vlist.replaceChildren(...[...(room.vital ?? [])].reverse().map(vrow)); auto.replaceChildren(table(autoRows())); }
        return;
      }
      const x = summary(room), s = JSON.stringify([x, room.vital, refusedWhy(room, H)]); if (built === 'r' && s === sig) return; built = 'r'; sig = s; const v = [...(room.vital ?? [])].reverse();
      body.replaceChildren(...(!x.kind && !v.length ? [el('p', {}, '아직 적은 환자 정보가 없습니다.')] : [el('h2.who', {}, x.title || '환자 종류를 고르지 않음'), v.length ? el('div.now', {}, el('b', {}, vitalText(v[0])), el('span.sub', {}, `${time(v[0].at)}에 적음`)) : el('p.sub', {}, '활력징후를 아직 적지 않았습니다.'),
        table([...x.rows.map(([, t, y]) => [t, y]), ...autoRows()]), v.length > 1 && el('h2', {}, '앞서 잰 활력징후'), v.length > 1 && el('ul.log', {}, v.slice(1).map(vrow)), x.empty.length && el('p.sub', {}, `아직 안 적음: ${x.empty.join(', ')}`)]).filter(Boolean));
    }
    return { node, retry: flush, unsaved: () => left().length, draw(r) { room = r; for (const [k, x] of wait) if (x.ok && (get(r, k) === x.v || Date.now() - x.ok > 5000)) wait.delete(k); redraw(); status(); } };
  }
  const api = { F, KIND, VITAL, NOTE, get, split, join, vitalText, readVital, typed, ready, refused, refusedWhy, summary, panel };
  if (typeof module !== 'undefined') module.exports = api; else root.PT = api;
})(globalThis);
