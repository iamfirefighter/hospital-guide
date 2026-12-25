// 환자 탭. 중증응급 환자정보 파악서식(산모·중증외상·소아)의 항목을 그대로 두되 이름·생년월일·거주지는 두지 않는다
(function (root) {
  const YN = ['있음', '없음'], DID = ['함', '안 함'];
  // 칸: [이름, 종류, 고를 것 또는 보기 글, 덧붙이는 글의 보기]  t = 글, c = 고르기, m = 고르고 덧붙이기
  const F = {
    ktas: ['pre-KTAS', 'c', ['1', '2', '3', '4', '5']], age: ['나이', 't', '예: 34세, 8개월'], sex: ['성별', 'c', ['남', '여']], cc: ['주증상', 't', '예: 가슴 통증 30분 전부터'],
    avpu: ['의식', 'm', ['명료(A)', '말에 반응(V)', '통증에 반응(P)', '무반응(U)'], '예: GCS 14'], state: ['환자 상태(평가)', 't', ''], hx: ['현병력·기저질환·복용 약', 't', '예: 고혈압, 아스피린'], fu: ['다니는 병원(F/U)', 't', ''],
    guard: ['보호자', 'm', YN, '관계 (예: 배우자)'], calltime: ['119 접수 시각', 't', '예: 18:40'], callnote: ['신고 내용', 't', ''], care: ['구급대원 처치', 't', '예: 산소 투여, 경추 고정'], tel: ['구급대 연락처', 't', '구급차 공용 전화'],
    week: ['임신 주수', 't', '예: 31주 2일'], conc: ['임신 방법', 'c', ['자연임신', '인공수정·시험관']], labor: ['진통', 'm', YN, '간격 (예: 5분)'], onset: ['진통 시작(onset)', 't', '예: 17:30'], rom: ['양수 파막', 'm', YN, '양'], bleed: ['출혈', 'm', YN, '양'],
    tpal: ['산과력(TPAL)', 't', '만삭-조산-유산-생존 자녀 (예: 1-0-1-1)'], para: ['초산·경산', 'c', ['초산모', '경산모']], edd: ['분만 예정일', 't', '예: 2월 14일'], fetus: ['태아 수', 'c', ['단태아', '다태아']], fwt: ['태아 몸무게', 't', '예: 1.8kg'], fpos: ['태아 위치', 't', '예: 머리가 아래'], birthno: ['몇 번째 아이', 't', ''],
    fhr: ['아기 심박수', 't', '예: 145회'], pnabn: ['산전검사 이상', 'm', YN, '내용'], us: ['마지막 초음파 소견', 't', ''], lung: ['폐성숙 주사', 'm', YN, '맞은 때'], toco: ['조기진통제 투여', 'm', YN, '약 이름, 맞은 때'], npo: ['금식(NPO)', 't', '예: 12시부터'], reason: ['전원 이유·병원 선정 요청 사유', 't', ''], nation: ['외국인이면 국적·보험', 't', ''],
    occur: ['발생 시각', 't', '예: 18:20'], mech: ['손상 기전', 't', '예: 3m 높이에서 떨어짐'], injury: ['손상 소견', 't', ''], pupil: ['동공 반응', 'm', ['정상', '이상'], '예: 오른쪽 5mm 무반응'], outer: ['외관상 특이 외상', 't', ''], md: ['의료지도', 'm', DID, '내용'], far: ['원거리 이송 동의', 'c', ['동의', '동의 안 함']], consent: ['개인정보 이용 동의', 'c', ['동의', '동의 안 함']],
    wt: ['체중', 't', '예: 12kg'], op: ['병력(수술력 등)', 't', ''], nwt: ['신생아: 태어난 체중', 't', ''], deliv: ['신생아: 분만 형태', 'c', ['자연분만', '제왕절개']],
  };
  const list = s => s.split(' ');
  const KIND = {   // a = 활력징후 앞(급한 것), b = 뒤
    m: { name: '산모', a: list('ktas age week cc labor onset rom bleed avpu'), b: list('fhr fetus fwt fpos birthno para tpal edd conc fu us pnabn hx lung toco npo reason guard calltime callnote nation tel') },
    t: { name: '중증외상', a: list('ktas age sex mech cc avpu pupil injury'), b: list('state outer care md hx guard occur calltime callnote far consent tel'), label: { cc: '주관적 호소 증상', avpu: '의식 수준' } },
    c: { name: '소아', a: list('ktas age sex wt cc avpu state'), b: list('hx fu op guard calltime callnote nwt deliv far consent tel'), label: { cc: '지금 가장 급한 증상', avpu: '의식 수준', calltime: '신고 일시' } },
    g: { name: '일반', a: list('ktas age sex cc avpu'), b: list('state hx fu care guard calltime callnote tel') },
  };
  const VITAL = { sys: ['혈압 위', 0, 300], dia: ['혈압 아래', 0, 300], hr: ['맥박', 0, 300], rr: ['호흡', 0, 100], bt: ['체온', 20, 45], sp: ['산소포화도', 0, 100] };
  const get = (r, k) => r.pt?.[k]?.v ?? '', label = (kind, k) => KIND[kind]?.label?.[k] ?? F[k][0];
  const split = (v, opts) => { const o = opts.find(x => v === x || v.startsWith(x + ' / ')); return o ? [o, v.slice(o.length + 3)] : ['', v]; }, join = (o, t) => o && t ? `${o} / ${t}` : o || t;
  const vitalText = x => [(x.sys !== undefined || x.dia !== undefined) && `혈압 ${x.sys ?? '?'}/${x.dia ?? '?'}`, x.hr !== undefined && `맥박 ${x.hr}`, x.rr !== undefined && `호흡 ${x.rr}`, x.bt !== undefined && `체온 ${x.bt}℃`, x.sp !== undefined && `산소포화도 ${x.sp}%`, x.memo].filter(Boolean).join(', ');
  // 적은 활력징후를 숫자로. 범위를 벗어나거나 숫자가 아니면 그 칸 이름을 돌려준다
  function readVital(raw) {
    const out = {}; for (const [k, [name, lo, hi]] of Object.entries(VITAL)) { const s = String(raw[k] ?? '').trim().replace(',', '.'); if (!s) continue; const n = Number(s); if (!/^\d+(\.\d+)?$/.test(s) || n < lo || n > hi) return { bad: name }; out[k] = n; }
    const memo = String(raw.memo ?? '').trim().slice(0, 60); if (memo) out.memo = memo; return Object.keys(out).length ? { ok: out } : { bad: '' };
  }
  const refused = (r, H) => [...new Set(r.log.filter(l => l.result === 'no' && !l.reopened).map(l => l.hid))].map(i => H.find(h => h.id === i)?.name).filter(Boolean);
  function summary(r) {
    const kind = get(r, 'kind'), K = KIND[kind], keys = K ? [...K.a, ...K.b] : [], done = keys.filter(k => get(r, k)), head = ['age', 'sex', 'week'].filter(k => keys.includes(k) && get(r, k)), ktas = get(r, 'ktas');
    const last = [...Object.values(r.pt ?? {}), ...(r.vital ?? [])].sort((a, b) => b.at - a.at)[0];
    return { kind, title: [K?.name, ktas && `KTAS ${ktas}`, ...head.map(k => k === 'week' ? `임신 ${get(r, k)}` : get(r, k))].filter(Boolean).join(' · '), rows: done.filter(k => k !== 'ktas' && !head.includes(k)).map(k => [k, label(kind, k), get(r, k)]), empty: keys.filter(k => !get(r, k)).map(k => label(kind, k)), last };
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
    const value = k => wait.get(k)?.v ?? get(room, k);
    function control(kind, k) {
      const [, type, a, b] = F[k], name = label(kind, k), box = el('div.q', { 'data-q': k }, el('span.qn', {}, name));
      if (type === 't') { const i = el('input', { maxlength: 200, autocomplete: 'off', placeholder: a, 'aria-label': name, oninput: () => put(k, i.value.trim()), onchange: () => put(k, i.value.trim(), true) }); box.append(i); ctl[k] = v => { if (document.activeElement !== i && i.value !== v) i.value = v; }; return box; }
      let cur = ''; const i = type === 'm' && el('input', { maxlength: 150, autocomplete: 'off', placeholder: b, 'aria-label': `${name} 덧붙이기`, oninput: () => put(k, join(cur, i.value.trim())), onchange: () => put(k, join(cur, i.value.trim()), true) });
      const bs = a.map(o => el('button', { onclick: () => { cur = cur === o ? '' : o; paint(); put(k, join(cur, i ? i.value.trim() : ''), true); } }, o)), paint = () => bs.forEach((x, n) => x.setAttribute('aria-pressed', String(a[n] === cur)));
      box.append(el('div.opts', { role: 'group', 'aria-label': name }, bs)); if (i) box.append(i);
      ctl[k] = v => { const [o, t] = split(v, a); if (!i || document.activeElement !== i) { cur = o; paint(); if (i && i.value !== t) i.value = t; } }; return box;
    }
    function vitals() {
      const ins = Object.fromEntries(Object.entries(VITAL).map(([k, [n]]) => [k, el('input', { inputmode: 'decimal', maxlength: 5, autocomplete: 'off', 'aria-label': n, 'data-v': k })])), memo = el('input', { maxlength: 60, autocomplete: 'off', placeholder: '덧붙일 말 (예: 혈압이 안 잡힘)', 'aria-label': '활력징후 덧붙일 말', 'data-v': 'memo' });
      const cell = (t, ...x) => el('label.vc', {}, el('span', {}, t), ...x), save = el('button.go', { onclick: async () => {
        const got = readVital(Object.fromEntries([...Object.entries(ins), ['memo', memo]].map(([k, i]) => [k, i.value]))); if (!got.ok) return toast(got.bad ? `${got.bad} 숫자를 확인하세요.` : '활력징후를 하나 이상 적으세요.');
        save.disabled = true; const ok = await act('vital', got.ok); save.disabled = false; if (ok) { for (const i of [...Object.values(ins), memo]) i.value = ''; } else if (ok === false) toast('활력징후를 저장하지 못했습니다. 다시 눌러 주세요.');
      } }, '활력징후 올리기');
      return el('div.vit', {}, el('h2', {}, '활력징후'), el('div.vg', {}, el('div.vc.bp', {}, el('span', {}, '혈압'), el('div', {}, ins.sys, '/', ins.dia)), cell('맥박', ins.hr), cell('호흡', ins.rr), cell('체온', ins.bt), cell('산소포화도', ins.sp)), memo, save, vlist = el('ul.log'));
    }
    const vrow = x => el('li', {}, el('b', {}, time(x.at)), ` ${vitalText(x)} `, el('span.sub', {}, x.by), write && x.pid === self().pid && el('button', { onclick: () => act('unvital', x.id) }, '지우기'));
    const autoRows = () => { const no = refused(room, H); return [['출동 구급대', room.unit], ['사전 의뢰 기관', no.length ? `${no.length}곳 수용 불가: ${no.join(', ')}` : '아직 없음']]; };
    const table = rows => el('dl.sum', {}, rows.flatMap(([t, v]) => [el('dt', {}, t), el('dd', {}, v)]));
    function redraw() {
      if (!room) return; mode.forEach((b, i) => b.setAttribute('aria-pressed', String(write === !i))); const kind = value('kind'), K = KIND[kind];
      if (write) {
        const want = 'w' + kind; if (built !== want) {
          built = want; ctl = {}; vlist = auto = null;
          body.replaceChildren(el('div.kinds', { role: 'group', 'aria-label': '환자 종류' }, Object.entries(KIND).map(([k, x]) => el('button', { 'aria-pressed': String(k === kind), onclick: () => { put('kind', k, true); redraw(); } }, x.name))),
            ...(K ? [el('div.qs', {}, K.a.map(k => control(kind, k))), vit = vitals(), el('div.qs', {}, K.b.map(k => control(kind, k))), el('h2', {}, '앱이 저절로 채우는 것'), auto = el('div')] : [el('p.sub', {}, '환자 종류를 먼저 고르세요. 모르는 칸은 비워 두면 됩니다.')])); sig = '';
        }
        for (const [k, set] of Object.entries(ctl)) set(value(k));
        const s = JSON.stringify([room.vital, refused(room, H)]); if (K && s !== sig) { sig = s; vlist.replaceChildren(...[...(room.vital ?? [])].reverse().map(vrow)); auto.replaceChildren(table(autoRows())); }
        return;
      }
      const x = summary(room), s = JSON.stringify([x, room.vital, refused(room, H)]); if (built === 'r' && s === sig) return; built = 'r'; sig = s; const v = [...(room.vital ?? [])].reverse();
      body.replaceChildren(...(!x.kind && !v.length ? [el('p', {}, '아직 적은 환자 정보가 없습니다.')] : [el('h2.who', {}, x.title || '환자 종류를 고르지 않음'), v.length ? el('div.now', {}, el('b', {}, vitalText(v[0])), el('span.sub', {}, `${time(v[0].at)}에 적음`)) : el('p.sub', {}, '활력징후를 아직 적지 않았습니다.'),
        table([...x.rows.map(([, t, y]) => [t, y]), ...autoRows()]), v.length > 1 && el('h2', {}, '앞서 잰 활력징후'), v.length > 1 && el('ul.log', {}, v.slice(1).map(vrow)), x.empty.length && el('p.sub', {}, `아직 안 적음: ${x.empty.join(', ')}`)]).filter(Boolean));
    }
    return { node, retry: flush, unsaved: () => left().length, draw(r) { room = r; for (const [k, x] of wait) if (x.ok && (get(r, k) === x.v || Date.now() - x.ok > 5000)) wait.delete(k); redraw(); status(); } };
  }
  const api = { F, KIND, VITAL, NOTE, get, split, join, vitalText, readVital, refused, summary, panel };
  if (typeof module !== 'undefined') module.exports = api; else root.PT = api;
})(globalThis);
