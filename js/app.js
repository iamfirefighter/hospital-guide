// 샘플 화면. 방 자료를 어디에 두는지는 저장소(store-local.js / store-live.js)가 맡는다.
(async function () {
  const { USERS } = SAMPLE, real = globalThis.REAL, H = real?.H ?? SAMPLE.H;
  // 공개판은 js/config.js가 서버 주소를 HOSP로 준다. 이 컴퓨터에서는 서버에 묻는다
  // 병원자료/서버.mjs로 열었고 카카오 키가 있으면 진짜 소요시간, 아니면 가짜
  const relay = globalThis.HOSP ?? (real && await fetch('/route/status', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)), live = !!relay?.ready, practice = !relay?.db || !!relay.sample;   // practice = 지어낸 번호로 하는 연습. 전화를 실제로 걸지 않는다
  const route = live ? null : SAMPLE.route, KEY = live ? 'hosp-guide-live' : real ? 'hosp-guide-real' : 'hosp-guide-sample';
  // 병원 자료에는 과목이 53가지지만 구급대가 고를 것은 이송 때 찾는 13가지만 둔다. 병원에 등록된 과목 자료는 그대로다
  const DEPTS = ['내과', '외과', '산부인과', '소아청소년과', '신경외과', '신경과', '심장혈관흉부외과', '정형외과', '안과', '이비인후과', '성형외과', '비뇨의학과', '정신건강의학과'].filter(d => H.some(h => h.depts.includes(d)));
  const $ = s => document.querySelector(s);
  const SVG = 'http://www.w3.org/2000/svg';
  // 글자는 모두 textContent로 넣는다(채팅·이름에 태그가 있어도 실행되지 않는다)
  function el(tag, props = {}, ...kids) {
    const [t, ...cls] = tag.split('.'), svg = ['svg', 'circle', 'text', 'g', 'path'].includes(t);
    const n = svg ? document.createElementNS(SVG, t) : document.createElement(t);
    if (cls.length) n.setAttribute('class', cls.filter(Boolean).join(' '));
    for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v);
    n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
  }
  const time = ms => new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const toast = s => { $('#toast').textContent = s; clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').textContent = ''; }, 4000); };

  const DRIVE_KM = 30;                               // '계속 이동' 시연은 여기서 멈춘다(길찾기 약 100회)

  // ── 이 창의 상태 ──
  // 비밀번호를 쓰는 화면에서는 이 기기에 등록한 사람들, 아니면 시연용 다섯 사람
  const own = !!relay?.auth, NOBODY = { pid: '', role: 'amb', sido: '', org: '', name: '' };
  const people = () => { if (!own) return USERS; try { const v = JSON.parse(localStorage.getItem('hosp-me')); return Array.isArray(v) ? v.map(u => u.role === 'deputy' ? { ...u, org: `${u.sido} 구급상황관리센터` } : u.role === 'chief' ? { ...u, org: '중앙 구급상황관리센터' } : u) : []; } catch { return []; } }, setPeople = v => localStorage.setItem('hosp-me', JSON.stringify(v));
  const find = pid => people().find(u => u.pid === pid);
  let me = find(sessionStorage.getItem('who')) ?? (own ? find(localStorage.getItem('hosp-last')) : null) ?? people()[0] ?? NOBODY, editing = false;
  let roomId = '', order = [], tab = 'list', shell = null, driving = null, heading = 0;

  // ── 켜고 끄기: 등급은 이 기기에 기억하고, 반경은 방마다 10~50km에서 시작한다. 각자 화면에만 적용된다 ──
  const graded = H.some(h => h.lv), KMS = [...L.C.RINGS, ...L.C.FAR], kmName = km => km === 1000 ? '전국' : `${km}km`;
  let lv = [1, 2]; try { const a = JSON.parse(localStorage.getItem('hosp-lv')); if (Array.isArray(a) && a.length && a.every(x => [1, 2, 3, 4].includes(x))) lv = a; } catch { /* 처음 상태 */ }
  const picks = new Map(), pick = () => { if (!picks.has(roomId)) picks.set(roomId, { km: [...L.C.RINGS], off: [] }); return picks.get(roomId); };
  const V = () => ({ lv: graded ? lv : null, km: roomId ? pick().km : L.C.RINGS });
  function flip(list, x) { const next = list.includes(x) ? list.filter(y => y !== x) : [...list, x]; if (!next.length) { toast('하나는 켜 두어야 합니다.'); return list; } return next; }
  function flipLv(x) { lv = flip(lv, x); localStorage.setItem('hosp-lv', JSON.stringify(lv)); order = []; draw(); S.poke(); }
  function flipKm(x) { const p = pick(), had = p.km.includes(x); p.km = flip(p.km, x); p.off = p.km.includes(x) ? p.off.filter(y => y !== x) : had ? [...p.off, x] : p.off; order = []; draw(); S.poke(); }

  // ── 비밀번호: 맞으면 서버가 준 표를 이 기기에 두고, 비밀번호가 바뀔 때까지 다시 묻지 않는다 ──
  const place = () => ({ amb: `구급대 ${me.sido}`, deputy: `구급상황관리센터 ${me.sido}`, chief: '중앙구급상황관리센터 전국', nemc: '중앙응급의료상황실 전국' }[me.role]);
  const passes = () => { try { return JSON.parse(localStorage.getItem('hosp-pass')) ?? {}; } catch { return {}; } }, setPass = (p, t) => { const all = passes(); if (t) all[p] = t; else delete all[p]; localStorage.setItem('hosp-pass', JSON.stringify(all)); };
  const pass = () => passes()[place()]?.token;        // { token: 표, list: 상황실이 방 목록을 받는 자리 }
  const free = () => relay?.open === 'yes' || (relay?.open === 'amb' && me.role === 'amb');   // 비밀번호를 묻지 않는 사람
  const locked = () => own && (!me.pid || !pass());
  let after = null;                                  // 비밀번호를 넣은 뒤 이어서 할 일
  function denied(p = place()) { if (!passes()[p]?.token) return; setPass(p, { list: passes()[p].list }); if (!free()) toast('비밀번호가 바뀌었습니다. 새 비밀번호를 넣어 주세요.'); if (p !== place()) return; const id = roomId; leave(); if (id) after = () => enter(id); }
  const auth = () => pass() ? { Authorization: `Bearer ${pass()}` } : {}, api = relay?.api ?? '';
  askRoutes.auth = auth; askRoutes.denied = () => denied(); askRoutes.url = api + '/route'; if (api) askRoutes.at = id => { const h = H.find(x => x.id === id); return [h.lat, h.lon]; };
  // 서버에 묻기. 안 되면 null
  async function server(path, body) {
    if (locked()) return null; const p = place();
    try { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...auth() }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) }); if (r.status === 401) denied(p); return r.ok ? await r.json() : null; } catch { return null; }
  }
  // 서버가 거절한 까닭까지 필요할 때. {ok, error, …}
  async function tell(path, body) {
    if (locked()) return { error: '다시 들어와 주세요.' }; const p = place();
    try { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...auth() }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }), b = await r.json(); if (r.status === 401) denied(p); return { ...b, ok: r.ok }; } catch { return { error: '서버에 연결하지 못했습니다. 잠시 뒤 다시 하세요.' }; }
  }
  async function login(p, code) {                    // 맞으면 '', 아니면 까닭
    try {
      const r = await fetch(api + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ place: p, code, old: passes()[p]?.list }), signal: AbortSignal.timeout(10000) }), b = await r.json(); if (!r.ok) return b.error;
      setPass(p, b); if (p === place()) { const f = after; after = null; S.reset(); if (f) f(); else leave(); } return '';
    } catch { return '서버에 연결하지 못했습니다. 잠시 뒤 다시 하세요.'; }
  }
  function drawOpen() {                              // 비밀번호를 안 쓸 때: 묻지 않고 바로 들어간다
    const p = place(); if ($('#login')?.dataset.p === p) return;
    const why = el('p.sub', { role: 'alert' }, '연결하는 중…'), again = el('button', { hidden: true, onclick: () => go() }, '다시 하기'), go = async () => { again.hidden = true; why.textContent = '연결하는 중…'; const s = await login(p); if (s) { why.textContent = s; again.hidden = false; } };
    first(...SLOGAN, el('section.card', { id: 'login', 'data-p': p }, why, again)); go();
  }
  function drawLogin() {
    if (free()) return drawOpen();
    const p = place(); if ($('#login')?.dataset.p === p) return;    // 적는 도중 지워지지 않게
    const code = el('input', { id: 'code', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 20, placeholder: '비밀번호', 'aria-label': '비밀번호' }), why = el('p.s-no', { role: 'alert' });
    const go = async e => {
      e.preventDefault(); why.textContent = ''; if (!code.value.trim()) { why.textContent = '비밀번호를 넣어 주세요.'; return; }
      const bad = await login(p, code.value); if (bad) { why.textContent = bad; code.select(); }
    };
    first(...SLOGAN, el('section.card', { id: 'login', 'data-p': p }, el('h2', {}, `${{ amb: `${me.sido} 구급대`, deputy: `${me.sido} 구급상황관리센터`, chief: '중앙 구급상황관리센터', nemc: '중앙응급의료상황실' }[me.role]} 비밀번호`),
      el('p.sub', {}, '이 기기에서 한 번만 넣으면 비밀번호가 바뀔 때까지 다시 묻지 않습니다.'), el('form.line', { onsubmit: go, style: 'margin-top:10px' }, code, el('button.go.main', {}, '확인')), why));
  }

  let S;                                             // 저장소. 로컬(store-local.js) 또는 Firebase(store-live.js)
  const gps = makeGps({ place: p => S.offline() ? false : S.act('place', p), draw: () => draw() });
  async function enter(id) {
    leave(false); if (locked()) { after = () => enter(id); home(); return ''; }
    const why = await S.enter(id); if (why) { toast(why); home(); return why; }
    roomId = id; order = []; tab = 'list'; shell = null; sessionStorage.setItem('room', id); draw(); askCall();
    const r = S.get(id); if (r?.amb.acc !== undefined && r.owner === S.self().pid) gps.start({ ...r.amb });   // 실제 위치로 만든 방이고 내가 만든 구급대
    return '';
  }
  function leave(show = true) { gps.stop(); hot = {}; dialed = {}; fixAt = 0; hotAsked = new Set(); hotWait = 0; $('#info').close(); $('#yes').close(); $('#photo').close(); clearInterval(driving); driving = null; roomId = ''; shell = null; S.leave(); $('#app').replaceChildren(); if (show) { home(); check(); } }
  // 상황실은 방 목록을 저장소에서 바로 받으므로, 비밀번호가 바뀌었는지는 2분마다 서버에 따로 묻는다
  const check = () => { if (own && me.role !== 'amb' && !locked()) server('/check', {}); };
  setInterval(() => { check(); hotAsked = new Set(); if (roomId) draw(); }, 120000);   // 고친 번호가 열린 방에도 2분 안에 나온다
  function home() { sessionStorage.removeItem('room'); history.replaceState(null, '', location.pathname + location.search); roomId = ''; shell = null; draw(); }
  function openLink() {
    const id = /^#room=([0-9a-f]{36})$/.exec(location.hash)?.[1]; if (!id) return false;
    S.invited(id); enter(id); return true;
  }

  // 어디까지 읽었는지는 이 기기에만 둔다. 채팅은 6시간이면 사라지므로 하루 지난 것은 버린다
  const readKey = () => `hosp-read-${me.pid}`, reads = () => { try { return JSON.parse(localStorage.getItem(readKey())) ?? {}; } catch { return {}; } };
  const unread = r => L.unread(r, reads()[r.id] ?? 0, Date.now());
  function markRead(r) {
    const last = r.chat.at(-1)?.at ?? 0, all = reads(); if (last <= (all[r.id] ?? 0)) return;
    localStorage.setItem(readKey(), JSON.stringify(Object.fromEntries([...Object.entries(all).filter(([, t]) => Date.now() - t < 86400000), [r.id, last]])));
  }
  // ── 전화하고 돌아왔을 때: 놓친 것을 새로 받고, 방금 전화한 병원의 결과를 묻는다 ──
  // 통화 중에 휴대폰이 앱을 닫아도 이어지게 이 기기에 적어 둔다 {room, hid, who, at}
  const calling = { get() { try { const p = JSON.parse(localStorage.getItem('hosp-call')); return p?.who === me.pid && Date.now() - p.at < 86400000 ? p : null; } catch { return null; } }, set: p => localStorage.setItem('hosp-call', JSON.stringify(p)), clear: () => localStorage.removeItem('hosp-call') };
  let asking = '';                                   // 지금 결과를 묻고 있는 병원
  const myCall = (r, hid) => { const c = r?.call[hid]; return c?.st === 'calling' && c.pid === S.self().pid; };
  function askCall() {
    const p = calling.get(), r = roomId && S.get(roomId); if (!p || p.room !== roomId || !r || $('#ask').open) return;
    if (!myCall(r, p.hid)) return calling.clear();
    const h = H.find(x => x.id === p.hid), answer = async st => {
      const done = await S.act('result', p.hid, st); if (done === null) return setTimeout(askCall, 3000);   // 저장이 안 됐으면 다시 묻는다
      calling.clear(); if (done !== false && st === 'no') askWhy(p.hid, true);   // 다음 병원은 묻지 않고 목록으로 돌아간다
    };
    dialog(`${h.name}, 받아 준다고 했나요?`, real && practice ? '시연이라 실제로 걸지 않고, 통화가 끝났다고 보고 묻습니다.' : '통화 결과를 누르면 모두에게 바로 보입니다.',
      [['수용 불가', () => answer('no'), 'no'], ['수용 가능', () => accept(p.hid, askCall), 'yes'], ['아직 통화 중'], hot[p.hid]?.length > 1 && ['다른 번호로 걸기', () => pickTel(h)]].filter(Boolean));
    $('#ask').classList.add('big'); asking = p.hid;
  }
  // 수용 가능은 모두에게 창을 띄우므로 한 번 더 묻는다. 아니면 back으로 돌아간다
  const said = new Set(), undid = new Set();         // 내가 누른 것은 내 화면에 창을 띄우지 않는다
  function accept(hid, back) {
    const h = H.find(x => x.id === hid);
    dialog(`${h.name}, 정말 받아 준다고 했나요?`, '맞으면 방에 있는 모두의 화면에 이 병원으로 정해졌다는 창이 뜹니다.', [['아니요', () => back?.()], ['네, 수용 가능', async () => {
      said.add(hid); const ok = await S.act('result', hid, 'yes'); if (ok) { if (calling.get()?.hid === hid) calling.clear(); return toast('모두에게 알렸습니다.'); }
      said.delete(hid); if (ok === null) return back && setTimeout(back, 3000); toast('이미 다른 결과로 바뀐 병원입니다.');
    }, 'yes']]); $('#ask').classList.add('big'); asking = hid;
  }
  // 수용 가능(또는 취소) 알림창. 이미 본 것은 이 기기에 적어 두어, 나갔다 들어와도 못 본 것만 뜬다
  const yesKey = () => `hosp-yes-${me.pid}`, yesAll = () => { try { return JSON.parse(localStorage.getItem(yesKey())) ?? {}; } catch { return {}; } };
  const sawYes = (id, h) => localStorage.setItem(yesKey(), JSON.stringify({ ...Object.fromEntries(Object.entries(yesAll()).filter(([, x]) => Date.now() - x.t < 86400000)), [id]: { t: Date.now(), h } }));
  let news = {}, newsAt = null;                      // 아직 닫지 않은 알림. 창을 닫아야 본 것으로 친다(뜬 채로 앱이 꺼지면 다시 뜬다)
  function tellYes(r, v) {
    const old = { ...yesAll()[r.id]?.h }, now = Object.fromEntries(Object.entries(r.call).filter(([, c]) => c.st === 'yes').map(([k, c]) => [k, c.at])), was = JSON.stringify([news, newsAt]); let mine = false;
    for (const k in now) if (old[k] !== now[k]) { if (said.delete(k)) { old[k] = now[k]; mine = true; } else news[k] = 'yes'; }
    for (const k of new Set([...Object.keys(old), ...Object.keys(news)])) if (!now[k]) { if (undid.delete(k)) { delete old[k]; delete news[k]; mine = true; } else news[k] = 'gone'; }
    if (mine) sawYes(r.id, old); newsAt = { id: r.id, h: now }; if (JSON.stringify([news, newsAt]) === was) return;
    const d = $('#yes'), ids = Object.keys(news); if (!ids.length) return d.close();
    d.replaceChildren(...ids.map(k => { const x = v.find(x => x.id === k) ?? H.find(h => h.id === k), l = L.lastLog(r, k), ok = news[k] === 'yes'; return el(`div.${news[k]}`, {}, el('h2', {}, ok ? '★ 수용 가능' : '수용 가능 취소'), el('b.where', {}, x.name), el('p', {}, ok ? [x.min !== undefined && `${x.min}분`, x.km !== undefined && `도로 ${x.km < 10 ? x.km.toFixed(1) : Math.round(x.km)}km`, x.sido].filter(Boolean).join(' · ') : '수용 가능을 되돌렸습니다. 이 병원으로 가고 있다면 먼저 확인하세요.'), ok && l?.resultBy && el('p.sub', {}, `${time(l.ended)} ${l.resultBy}`)); }),
      el('div.line', {}, el('button', { onclick: () => { d.close(); show(ids[0]); } }, '목록에서 보기'), el('button.go', { onclick: () => d.close() }, '확인'))); if (!d.open) d.showModal();
  }
  // 수용 불가 이유. 결과는 이미 저장된 뒤라, 급하면 건너뛰어도 된다
  function askWhy(hid, fresh) {
    const r = roomId && S.get(roomId); if (!r || $('#ask').open) return; const h = H.find(x => x.id === hid), was = L.lastLog(r, hid) ?? {};
    const memo = el('input', { id: 'why-memo', maxlength: 50, autocomplete: 'off', placeholder: '이유 메모 (환자 정보는 적지 마세요)', 'aria-label': '기타 이유 메모' }); memo.value = was.memo ?? '';
    const boxes = Object.entries(L.WHY).map(([k, t]) => { const i = el('input', { type: 'checkbox', value: k }); i.checked = !!was.why?.includes(k); return [i, el('label.pick', {}, i, t)]; }), list = el('div.whys', { role: 'group', 'aria-label': '수용 불가 이유' }, boxes.map(([, l]) => l), memo);
    const picked = () => boxes.filter(([i]) => i.checked).map(([i]) => i.value).join('');
    dialog(`${h.name}, 왜 안 된다고 했나요?`, '여러 개를 골라도 됩니다. 방에 있는 모두에게 보입니다.', [[fresh ? '건너뛰기' : '취소'], ['저장', async () => { if (await S.act('why', hid, picked(), memo.value.trim()) === false) toast('이유를 저장하지 못했습니다.'); }, 'go']]);
    const d = $('#ask'), save = d.querySelector('.go'), sync = () => { save.disabled = !picked(); memo.hidden = !picked().includes('z'); };
    list.addEventListener('change', e => { sync(); if (e.target.value === 'z' && e.target.checked) memo.focus(); }); d.querySelector('.line').before(list); d.classList.add('big'); sync();
  }
  // 수용 불가였던 곳에 다시 전화: 몇 분 전에 왜 안 됐는지 보여 준다
  const refused = (r, x) => { const n = Math.floor((Date.now() - x.call.at) / 60000); return `${n < 1 ? '방금' : `${n}분 전`} ${L.whyText(L.lastLog(r, x.id)) || '수용 불가'}`; };
  function recall(x) { delete dialed[x.id]; return call({ ...x, retry: true }); }
  // 목록에서 누른 수용 불가
  async function refuse(hid) { if (await S.act('result', hid, 'no')) askWhy(hid); }
  let hiddenAt = 0;
  function back() { if (document.hidden) { hiddenAt ||= Date.now(); return; } if (hiddenAt && Date.now() - hiddenAt > 2000) { S.wake(); gps.now(); } hiddenAt = 0; draw(); askCall(); }
  document.addEventListener('visibilitychange', back); addEventListener('pageshow', e => { if (e.persisted) { S.wake(); draw(); askCall(); } });

  const ago = at => { const m = Math.floor(Math.max(0, Date.now() - at) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간 ${m % 60}분 전`; };
  function stageText(r) {
    const s = L.stage(r);
    const more = s.njoin ? ' / 중앙응급의료상황실 합류' : s.ncall ? ` / 중앙응급의료상황실 지원 요청 중 · ${ago(s.ncall.at)}` : '';
    return (s.join ? `중앙 구급상황관리센터 합류 · ${s.join.by}` : s.help ? `중앙 구급상황관리센터 지원 요청 중 · ${ago(s.help.at)}` : s.take ? `${r.sido} 구급상황관리센터 처리 중 · ${s.take.by}` : `${r.sido} 구급상황관리센터 확인 대기 · ${ago(r.made)} 요청`) + more;
  }
  setInterval(() => { if (roomId || me.role !== 'amb') draw(); }, 30000);      // 'n분 전' 갱신

  // ── 등록: 역할·시도·소속·이름. 이 기기에만 두고, 방에 들어갈 때 소속과 이름이 다른 참가자에게 보인다 ──
  function choose(u) {
    me = u ?? NOBODY; editing = false; if (own) { sessionStorage.setItem('who', me.pid); localStorage.setItem('hosp-last', me.pid); } else sessionStorage.setItem('who', me.pid);
    waiting = 0; fixAt = 0; fillWho(); S.reset(); const f = after; after = null; if (f) f(); else leave();
  }
  function fillWho() {
    who.replaceChildren(...people().map(u => el('option', { value: u.pid, selected: u.pid === me.pid && !editing }, `${u.role === 'amb' ? '구급대 · ' : ''}${u.org}${own ? ` ${u.name}` : ''}`)), ...(own ? [el('option', { value: 'new', selected: editing === 'new' || !me.pid }, '+ 새로 등록')] : []));
    $('#mine').hidden = !own || !me.pid || !!editing;
  }
  // 방에 들어가기 전 화면(등록·비밀번호·방 목록)은 모두 이 틀에 그린다
  const first = (title, sub, ...box) => $('#app').replaceChildren(el('div.first', {}, el('div.hero', {}, el('h1', {}, title), el('p', {}, sub)), el('div.desk', {}, box)));
  const SLOGAN = ['같은 병원에 두 번 전화하지 않게', '병원 전화 결과를 구급대와 센터가 함께 봅니다.'];
  function drawPerson() {
    const old = editing === 'edit' ? me : null, key = old?.pid ?? 'new'; if ($('#person')?.dataset.p === key) return;   // 적는 도중 지워지지 않게
    const role = el('select', { id: 'p-role', disabled: !!old }, [['amb', '구급대'], ['deputy', '시도 구급상황관리센터'], ['chief', '중앙 구급상황관리센터'], ['nemc', '중앙응급의료상황실']].map(([v, t]) => el('option', { value: v, selected: v === old?.role }, t)));
    const sido = el('select', { id: 'p-sido', disabled: !!old }, el('option', { value: '' }, '고르세요'), L.SIDOS.map(s => el('option', { value: s, selected: s === old?.sido }, s)));
    const input = (id, v, hint) => el('input', { id, value: v, maxlength: 20, autocomplete: 'off', placeholder: hint }), unit = input('p-unit', old?.role === 'amb' ? old.org.slice(old.sido.length + 1) : '', ''), name = input('p-name', old?.name ?? '', '예) 홍길동'), why = el('p.s-no', { role: 'alert' });
    const line = (t, n) => el('label.field', {}, el('span', {}, t), n), a = line('시도', sido), b = line('소속', unit);
    const fit = () => { a.hidden = ['chief', 'nemc'].includes(role.value); b.hidden = role.value !== 'amb'; unit.placeholder = '예) 천안구급대'; }; role.addEventListener('change', fit); fit();
    const pick = el('div.roles', { role: 'group', 'aria-label': '역할' }, [['amb', '', '구급대'], ['deputy', '시도 ', '구급상황관리센터'], ['chief', '중앙', '구급상황관리센터'], ['nemc', '', '중앙응급의료상황실']].map(([v, a, t]) => el('button', { type: 'button', 'data-r': v, disabled: !!old, onclick: () => { role.value = v; role.dispatchEvent(new Event('change')); } }, a && el('span', {}, a), t)));
    const mark = () => { for (const x of pick.children) x.setAttribute('aria-pressed', x.dataset.r === role.value); }; role.addEventListener('change', mark); mark(); role.hidden = true;
    const save = e => {
      e.preventDefault(); const p = L.person({ role: role.value, sido: sido.value, unit: unit.value, name: name.value }); if (typeof p === 'string') { why.textContent = p; return; }
      const u = { pid: old?.pid ?? newId(8), ...p }; setPeople(old ? people().map(x => x.pid === u.pid ? u : x) : [...people(), u]); choose(u);
    };
    const drop = () => {
      if (Object.keys(localStorage).some(k => k.startsWith('hosp-id-') && k.endsWith(`-${me.pid}`)) && me.role === 'amb') { why.textContent = '열어 둔 환자 방이 있습니다. 먼저 방을 닫아 주세요.'; return; }
      dialog('이 기기에서 지울까요?', `${me.org} ${me.name} 등록을 지웁니다. 다시 쓰려면 새로 등록해야 합니다.`, [['취소'], ['지우기', () => { const p = place(), rest = people().filter(x => x.pid !== me.pid); setPeople(rest); me = rest[0] ?? NOBODY; if (!rest.some(x => x.role === { 구급대: 'amb', 구급상황관리센터: 'deputy', 중앙구급상황관리센터: 'chief', 중앙응급의료상황실: 'nemc' }[p.split(' ')[0]] && p.endsWith(x.sido))) setPass(p); choose(rest[0]); }, 'no']]);
    };
    first(...SLOGAN, el('section.card', { id: 'person', 'data-p': key }, el('h2', {}, old ? '내 정보 고치기' : '누구인지 적어 주세요'),
      el('p.sub', {}, old ? '이미 들어간 방에는 예전 이름이 그대로 남습니다.' : '방에 들어가면 다른 참가자에게 소속과 이름이 보입니다. 전화한 기록에도 남습니다.'),
      el('form', { onsubmit: save }, role, pick, a, b, line('이름', name), why, el('div.line', { style: 'margin-top:18px' }, el('button.go.main', {}, old ? '고치기' : '다음'), me.pid && el('button', { type: 'button', onclick: () => choose(me) }, '취소'), old && el('button', { type: 'button', onclick: drop }, '이 기기에서 지우기')))));
  }
  let locating = false;
  async function request() {                         // 병원 선정 요청: 지금 위치를 잡아 방을 만든다. 가짜 위치로 몰래 바꾸지 않고 꼭 묻는다
    if (locating) return; const dept = $('#dept').value, make = async at => { const id = await S.create({ dept, at }); if (id) enter(id); else toast('방을 만들지 못했습니다.'); };
    if (!own || $('#fake')?.checked) return make(me.at);
    locating = true; draw(); let at, why; try { at = await gps.once(); if (L.fix(null, at) === 'out') { why = '한국 밖 위치가 잡혔습니다.'; at = null; } } catch (e) { why = e.message; } locating = false; if (roomId) return; draw();
    const again = () => request(); if (!at && !practice) return dialog('위치를 받지 못했습니다', `${why} 휴대폰 설정에서 위치를 켜고 다시 눌러 주세요.`, [['다시 찾기', again, 'go'], ['취소']]);
    if (!at) return dialog('위치를 받지 못했습니다', `${why} 시험용 위치로 만들면 ${me.sido}의 정해진 곳에서 시작합니다.`, [['다시 찾기', again, 'go'], ['시험용 위치로 만들기', () => make(me.at)], ['취소']]);
    if (at.acc > 1000) return dialog('위치가 정확하지 않습니다', `실제와 약 ${(at.acc / 1000).toFixed(1)}km까지 다를 수 있어, 가까운 병원 순서가 틀릴 수 있습니다.`, [['다시 찾기', again, 'go'], ['그대로 만들기', () => make(at)], ['취소']]);
    make(at);
  }
  function drawHome() {
    if (own && (!me.pid || editing)) return drawPerson();
    if (locked()) return drawLogin();
    const rooms = L.queue(S.list(), me);
    const box = [];
    if (me.role === 'amb') {
      const dept = el('select', { id: 'dept' }, el('option', { value: '' }, '과목 지정 안 함'), DEPTS.map(d => el('option', { value: d }, d)));
      const keep = $('#dept')?.value; if (keep) dept.value = keep; const fake = el('input', { id: 'fake', type: 'checkbox' }); fake.checked = !!$('#fake')?.checked;
      box.push(el('section.card', {}, el('h2', {}, '새 환자 방 만들기'), el('p.sub', {}, '방을 만들면 시도 구급상황관리센터에 병원 선정 요청으로 올라갑니다. 환자 이름이나 연락처는 적지 않습니다.'),
        el('div.make', {}, el('label.field', {}, el('span', {}, '필요한 과목'), dept), el('button.go.main', { onclick: request, disabled: locating }, locating ? '위치 찾는 중…' : '병원 선정 요청')),
        own && practice && el('label.check', {}, fake, `시험용 위치 쓰기(${me.sido}의 정해진 곳에서 시작, 이동 연습 가능)`)));
    }
    const title = { amb: '내 환자 방', deputy: `${me.sido} 환자 방`, chief: '전국 환자 방', nemc: '지원 요청받은 환자 방' }[me.role];
    box.push(el('section.card', {}, el('h2', {}, `${title} ${rooms.length}곳`), rooms.length ? el('div.rooms', {}, rooms.map(r => {
      const c = Object.values(r.call), n = s => c.filter(x => x.st === s).length, news = unread(r);
      const at = L.stage(r).now, hot = me.role === 'deputy' ? at === 'new' && '새 요청' : me.role === 'chief' ? at === 'help' && '지원 요청' : me.role === 'nemc' && !L.stage(r).njoin && '지원 요청';
      return el(`button.${hot ? 'hot' : ''}`, { onclick: () => enter(r.id) }, el('div', {}, hot && el('span.call', {}, hot), `${r.unit} · ${r.dept || '과목 지정 안 함'} · ${time(r.made)}`, news > 0 && el('span.news', {}, `새 채팅 ${news}`)), el(`div.stage.${at}`, {}, stageText(r)), el('div.sub', {}, `전화 중 ${n('calling')} · 수용 불가 ${n('no')} · 수용 가능 ${n('yes')}`));
    })) : el('p.sub', {}, me.role === 'amb' ? '아직 만든 방이 없습니다.' : me.role === 'nemc' ? '요청받은 방이 없습니다. 시도 구급상황관리센터가 지원을 요청하면 여기에 나타납니다.' : '열린 방이 없습니다. 구급대 역할로 방을 만들면 여기에 나타납니다.')));
    if (own && me.admin) { box.push(el('section.card', {}, el('div.line', {}, el('div.grow', {}, el('h2', { style: 'margin:0' }, '핫라인 번호 확인'), el('p.sub', {}, waiting ? `틀렸다고 알려 온 번호가 ${waiting}건 있습니다.` : '틀렸다고 알려 온 번호를 확인하고 바꿉니다.')), el(`button.${waiting ? 'go' : ''}`, { onclick: showFix }, waiting ? `확인할 번호 ${waiting}건` : '열기')))); countFix(); }
    first(me.org, own ? me.name : '병원 전화 결과를 함께 봅니다.', ...box); $('.first').classList.add('in');
  }

  // ── 방 화면 ──
  function build(r) {
    const s = shell = { rows: new Map() };
    const tabs = [['list', '병원'], ['pt', '환자'], ['area', '담당'], ['chat', '채팅'], ['log', '기록']];
    s.tabs = tabs.map(([k, t]) => el('button', { role: 'tab', 'data-k': k, onclick: () => { tab = k; draw(); } }, t));
    s.lv = graded ? [1, 2, 3, 4].map(i => el('button.sw', { onclick: () => flipLv(i) }, el(`b.lvdot.lv${i}`), L.LEVEL[i])) : [];
    s.km = KMS.map(km => el('button.sw', { onclick: () => flipKm(km) }, kmName(km)));
    s.map = el('div.map'); s.state = el('p.state'); s.info = el('p.sub'); s.stage = el('section.card.steps'); s.ul = el('ol.list'); s.again = el('div.line.again', { hidden: true });
    s.more = el('button.more', { onclick: async () => { const n = await S.act('more', order); if (n) toast(live ? `${n}곳의 시간을 묻는 중입니다.` : `${n}곳의 시간을 계산했습니다.`); } });
    s.area = el('div'); s.msgs = el('ul.log.chat'); s.logs = el('div');
    const input = el('input', { maxlength: 300, 'aria-label': '채팅 입력', placeholder: '환자 정보는 적지 마세요', autocomplete: 'off' });
    s.pages = {
      list: el('div', {}, el('div.find', {}, s.q = el('input', { type: 'search', maxlength: 30, autocomplete: 'off', placeholder: '병원 이름으로 찾기 (전국)', 'aria-label': '병원 이름으로 찾기', oninput: () => { held = false; draw(); }, onkeydown: e => { if (e.key === 'Enter') s.q.blur(); } }), s.wipe = el('button', { hidden: true, onclick: () => { s.q.value = ''; draw(); s.q.focus(); } }, '지우기')), s.qn = el('p.sub', { role: 'status', hidden: true }), s.info, s.again, s.ul, s.more), area: s.area, log: s.logs,
      chat: el('div', {}, el('p.sub', {}, '환자 이름·연락처·주민번호를 적지 마세요. ' + S.chatNote), s.msgs,
        el('form.line.say', { style: 'margin-top:10px', onsubmit: e => { e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ''; S.act('chat', text).then(x => { if (!x && !input.value) input.value = text; }); } }, input, S.photo && el('button', { type: 'button', onclick: pickPhoto }, '사진'), el('button.go', {}, '보내기'))),
    };
    s.pt = PT.panel({ el, act: (...a) => S.act(...a), offline: () => S.offline(), toast, time, H, self: () => S.self(), write: me.role === 'amb' }); s.pages.pt = s.pt.node;
    s.gps = el('div.gps');
    const mine = r.owner === S.self().pid, move = s.move = mine && practice && el('div', {}, el('h2', { style: 'margin-top:12px' }, '구급차 이동 (시연)'), el('div.line', {},
      el('select', { 'aria-label': '이동 방향', onchange: e => { heading = Number(e.target.value); } }, ['북쪽', '동쪽', '남쪽', '서쪽'].map((t, i) => el('option', { value: i * 90, selected: heading === i * 90 }, t))),
      el('button', { onclick: step }, '1km 이동'),
      s.drive = el('button', { onclick: () => { if (driving) { clearInterval(driving); driving = null; } else { let n = 1; driving = setInterval(() => { if (++n > DRIVE_KM) { clearInterval(driving); driving = null; toast(`시연이라 ${DRIVE_KM}km에서 멈췄습니다.`); return draw(); } step(); }, 1500); step(); } draw(); } })), s.calls = el('p.sub', { style: 'margin-top:6px' }));
    $('#app').replaceChildren(
      el('div.line', { style: 'margin-bottom:12px' }, el('button', { onclick: () => leave() }, '목록으로'), el('div.grow', {}, el('h1', {}, r.unit), el('p.sub', {}, `${r.dept ? '필요 과목 ' + r.dept : '과목 지정 안 함'} · ${time(r.made)} 개설`)),
        me.admin && el('button', { onclick: invite }, '문자로 초대'), (me.admin || mine) && el('button', { onclick: close }, '방 닫기')),
      s.stage, el('div.room', {}, el('div.left', {}, el('section.card', {}, s.state, graded && el('div.sws', { role: 'group', 'aria-label': '병원 등급 켜고 끄기' }, s.lv), el('div.sws', { role: 'group', 'aria-label': '반경 켜고 끄기' }, s.km), s.map,
        el('div.legend', {}, [['open', '찾는 중'], ['full', '모두 수용 불가'], ['empty', '병원 없음']].map(([c, t]) => el('span', {}, el('i.' + c), t))),
        el('div.legend', {}, [['calling', '전화 중'], ['no', '수용 불가'], ['yes', '수용 가능']].map(([k, t]) => { const i = el('b.lvdot.s' + k); i.innerHTML = ICONS[k]; return el('span', {}, i, t); })), s.gps, move)),
        el('section.card', {}, el('div.tabs', { role: 'tablist' }, s.tabs), Object.values(s.pages))));
  }
  // ── 채팅 사진: 이 기기에서 줄여 새 JPEG로 만든다. 다시 그리므로 찍은 곳 같은 숨은 정보는 남지 않는다 ──
  async function shrink(file) {
    const img = await createImageBitmap(file); let data = '';
    for (const [max, q] of [[1600, .75], [1600, .55], [1200, .5], [900, .4]]) {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = el('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) }), g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); data = c.toDataURL('image/jpeg', q).split(',')[1]; if (data.length <= 500000) break;
    }
    img.close(); return data.length <= 700000 ? data : '';
  }
  const jpeg = data => 'data:image/jpeg;base64,' + data;
  function pickPhoto() {
    const room = roomId, get = cam => { const i = el('input', { type: 'file', accept: 'image/*', ...(cam ? { capture: 'environment' } : {}) }); i.onchange = () => { if (i.files[0]) preview(i.files[0], room); }; pickPhoto.i = i; i.click(); };   // pickPhoto.i = 고르는 동안 버려지지 않게 잡아 둔다
    if (!matchMedia('(pointer: coarse)').matches) return get(false);
    dialog('사진 보내기', '환자 얼굴, 이름, 주민번호가 나오지 않게 해 주세요.', [['사진 찍기', () => get(true), 'go'], ['사진 고르기', () => get(false)], ['취소']]);
  }
  async function preview(file, room) {
    let data; try { data = await shrink(file); } catch { data = ''; } if (room !== roomId) return toast('방에서 나와 사진을 보내지 않았습니다.'); if (!data) return toast('이 사진은 열 수 없습니다. 다른 사진을 골라 주세요.');
    const d = $('#photo'), send = el('button.go', { onclick: async () => {
      send.disabled = true; send.textContent = '보내는 중…'; const ok = await S.act('photo', data); if (room !== roomId) return; if (ok) { if (send.isConnected) d.close(); return toast('사진을 보냈습니다.'); }
      send.disabled = false; send.textContent = '다시 보내기'; if (ok === false) toast('사진을 보내지 못했습니다.');
    } }, '보내기');
    d.replaceChildren(el('h2', {}, '이 사진을 보낼까요?'), el('p.warn', {}, '환자 얼굴, 이름, 주민번호가 보이면 보내지 마세요.'), el('img', { src: jpeg(data), alt: '보낼 사진' }), el('p.sub', {}, '방에 있는 모두가 봅니다. 6시간이 지나면 볼 수 없고, 방을 닫으면 지웁니다.'), el('div.line', {}, el('button', { onclick: () => d.close() }, '취소'), send)); if (!d.open) d.showModal();
  }
  async function seePhoto(c) {
    const d = $('#photo'), room = roomId, box = el('p.sub', {}, '사진을 받는 중…'); d.replaceChildren(el('p.sub', {}, `${time(c.at)} ${c.by}`), box, el('div.line', {}, el('button.go', { onclick: () => d.close() }, '닫기'))); if (!d.open) d.showModal();
    let v = null; try { v = await S.photo(c.photo); } catch { /* 아래에서 알린다 */ } if (room !== roomId || !box.isConnected) return;
    if (!v) { box.textContent = v === null ? '연결이 안 돼 사진을 받지 못했습니다. 닫고 다시 눌러 주세요.' : '지워졌거나 6시간이 지난 사진입니다.'; return; }
    const img = el('img', { src: jpeg(v), alt: `${c.by}이 보낸 사진` }); img.onclick = () => img.classList.toggle('full'); box.replaceWith(el('div.view', {}, img), el('p.sub', {}, '사진을 누르면 커집니다.'));
  }
  function step() {                                 // 1km 이동 = 시속 60km로 1분
    S.act('step', heading);
  }
  function invite() {
    const link = `${location.href.split('#')[0]}#room=${roomId}`;
    if (matchMedia('(pointer: coarse)').matches) location.href = `sms:?body=${encodeURIComponent('병원길라잡이 환자 방 ' + link)}`;
    else navigator.clipboard.writeText(link).then(() => toast('방 링크를 복사했습니다. 휴대폰에서는 문자 앱이 열립니다.'), () => dialog('방 링크', link, [['확인']]));
  }
  function dialog(title, text, buttons) {
    const d = $('#ask'); asking = ''; d.classList.remove('big'); d.replaceChildren(el('h2', {}, title), el('p', { style: 'overflow-wrap:anywhere' }, text), el('div.line', {}, buttons.map(([t, f, c]) => el('button.' + (c ?? ''), { onclick: () => { d.close(); f?.(); } }, t)))); d.showModal();
  }
  function close() {
    dialog('방을 닫을까요?', '위치·환자 정보·채팅·전화 기록이 모두 지워지고 되돌릴 수 없습니다. '+ (me.admin ? '이송지연 보고서나 전화 기록이 필요하면 먼저 받으세요.' : '기록이 필요하면 먼저 엑셀용 파일로 받으세요.'),
      [['취소'], ...(me.admin ? [['보고서 받기', report]] : []), ['기록 받기', save], ['방 닫기', () => S.close(roomId), 'no']]);
  }
  // 이송지연 보고(한글 파일). 서식은 누를 때만 받아 오고, 만드는 일은 이 기기 안에서만 한다
  async function report() {
    const r = S.get(roomId); if (!r) return;
    try { if (!globalThis.REPORT_FORM) await new Promise((ok, no) => { const s = el('script', { src: 'js/report-form.js' }); s.onload = ok; s.onerror = () => { s.remove(); no(new Error('서식')); }; document.head.append(s); }); }
    catch { return toast('보고서 서식을 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
    const now = Date.now(), url = URL.createObjectURL(new Blob([REPORT.make(REPORT_FORM, r, H, now)], { type: 'application/hwp+zip' }));
    el('a', { href: url, download: REPORT.fileName(r, now) }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); toast("보고서를 받았습니다. 파란색 '수정필요'를 고쳐 주세요.");
  }
  function save() {
    const r = S.get(roomId); if (!r) return;
    const url = URL.createObjectURL(new Blob([L.csv(r, H)], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: `병원전화기록_${new Date().toLocaleDateString('sv-SE')}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // 번호가 여러 개인 병원: 번호마다 한 줄. 방금 건 번호를 알려 주고 다음 번호를 눈에 띄게 한다
  const KIND = { 소방: '소방 전용', 참고: '참고용', 일반: '핫라인' };
  let dialed = {};                                   // {병원: {번호: 건 시각}} 이 화면에만 둔다
  function pickTel(h) {
    const d = $('#ask'), was = dialed[h.id] ?? {}, nums = hot[h.id] ?? [], next = nums.find(x => !was[x.n]); asking = ''; d.classList.remove('big');
    d.replaceChildren(el('h2', {}, h.name), el('p', {}, '어디로 걸까요?'), el('div.nums', {}, nums.map(x => el(`button.${x.k === '소방' ? 'fire' : ''}.${was[x.n] ? 'was' : x === next && Object.keys(was).length ? 'next' : ''}`, { onclick: () => { d.close(); call(h, x); } }, el('b', {}, x.n), el('span', {}, [KIND[x.k], x.t, was[x.n] && `방금 걸었음 ${time(was[x.n])}`].filter(Boolean).join(' · '))))), el('div.line', {}, el('button.wrong', { onclick: () => wrong(h) }, '번호가 틀려요'), el('button', { onclick: () => d.close() }, '취소'))); if (!d.open) d.showModal();
  }
  // 번호가 틀려요: 누구나 적어 보내고, 구급상황관리센터가 확인한 뒤에만 바뀐다
  function wrong(h) {
    const d = $('#ask'), nums = hot[h.id] ?? []; asking = ''; d.classList.remove('big');
    const which = el('select', { id: 'w-old' }, nums.map(x => el('option', { value: x.n }, x.n)), el('option', { value: '' }, '목록에 없는 번호 더하기')), n = el('input', { id: 'w-new', type: 'tel', maxlength: 20, autocomplete: 'off', placeholder: '예) 041-000-0000' }), gone = el('input', { id: 'w-gone', type: 'checkbox' }), why = el('input', { id: 'w-why', maxlength: 100, autocomplete: 'off', placeholder: '예) 응급실에서 직접 들음' }), bad = el('p.s-no', { role: 'alert' }), goneBox = el('label.check', {}, gone, '이제 안 쓰는 번호라 지우기');
    const sync = () => { goneBox.hidden = !which.value; if (!which.value) gone.checked = false; n.disabled = gone.checked; if (gone.checked) n.value = ''; }; which.addEventListener('change', sync); gone.addEventListener('change', sync);
    const send = el('button.go', {}, '보내기'), go = async e => { e.preventDefault(); if (send.disabled) return; bad.textContent = !gone.checked && !n.value.trim() ? '새 번호를 적어 주세요.' : !why.value.trim() ? '어떻게 아셨는지 적어 주세요.' : ''; if (bad.textContent) return;
      send.disabled = true; const r = await tell('/fix', { do: 'ask', room: roomId, hid: h.id, old: which.value, n: n.value.trim(), why: why.value.trim(), who: me.name }); send.disabled = false; if (!r.ok) { bad.textContent = r.error; return; } if (form.isConnected) d.close(); toast(r.same ? '같은 내용이 이미 확인을 기다리고 있습니다.' : `보냈습니다. ${h.sido} 구급상황관리센터가 확인하면 바뀝니다.`); };
    const line = (t, x) => el('label.field', {}, t, x), form = el('form', { onsubmit: go }, line('번호', which), line('새 번호', n), goneBox, line('이유', why), bad, el('div.line', {}, el('button', { type: 'button', onclick: () => d.close() }, '취소'), send));
    d.replaceChildren(el('h2', {}, `${h.name} 번호 고치기`), el('p.sub', {}, '구급상황관리센터가 병원에 확인한 뒤에 바뀝니다. 환자 정보는 적지 마세요.'), form); sync(); if (!d.open) d.showModal();
  }
  // 센터: 확인할 번호
  let waiting = 0, fixAt = 0;
  async function countFix() { if (!own || !api || !me.admin || locked() || roomId || document.hidden || Date.now() - fixAt < 55000) return; fixAt = Date.now(); const p = place(), g = await server('/fix', { do: 'list' }); if (g && p === place() && g.wait.length !== waiting) { waiting = g.wait.length; draw(); } }
  async function showFix() {
    const d = $('#info'), end = el('div.line', {}, el('button.go', { onclick: () => d.close() }, '닫기')), top = el('h2', {}, '핫라인 번호 확인'); d.dataset.id = 'fix'; if (!d.open) { d.replaceChildren(top, el('p.sub', {}, '받는 중…'), end); d.showModal(); }
    const p = place(), g = await tell('/fix', { do: 'list' }); if (d.dataset.id !== 'fix' || !d.open || p !== place()) return; if (!g.ok) return d.replaceChildren(top, el('p.s-no', {}, g.error), end); waiting = g.wait.length; fixAt = Date.now(); if (!roomId) draw();
    const on = ms => `${new Date(ms).getMonth() + 1}월 ${new Date(ms).getDate()}일 ${time(ms).slice(0, 5)}`, act = (f, what) => async e => { const b = [...d.querySelectorAll('button')]; for (const x of b) x.disabled = true; const r = await tell('/fix', { do: what, id: f.id, sido: f.sido, who: me.name }); if (!r.ok) toast(r.error); else toast({ yes: '번호를 바꿨습니다.', no: '바꾸지 않고 지웠습니다.', undo: '전 번호로 되돌렸습니다.' }[what]); showFix(); };
    const what = f => { const h = H.find(x => x.id === f.hid); return [el('div', {}, el('b', {}, h?.name ?? f.hid), el('span.sub', {}, ` ${f.sido} · 응급실 ${h?.tel || '번호 없음'}`)), el('div.chg', {}, f.old ? `${f.old} → ` : '더하기 ', el('b', {}, f.n || '지우기'))]; };
    d.replaceChildren(top, el('p.sub', {}, '병원에 전화해 확인한 뒤 누르세요.'), el('h3', {}, `확인할 번호 ${g.wait.length}건`), g.wait.length ? el('ul.fixes', {}, g.wait.map(f => el('li', {}, what(f), el('div.sub', {}, `이유: ${f.why}`), el('div.sub', {}, `${f.who.replace('중앙구급', '중앙 구급')} · ${on(f.at)}`), el('div.line', {}, el('button.no', { onclick: act(f, 'no') }, '아님'), el('button.yes', { onclick: act(f, 'yes') }, '맞음, 바꾸기'))))) : el('p.sub', {}, '확인할 번호가 없습니다.'),
      el('h3', {}, '처리한 기록'), g.done.length ? el('ul.fixes', {}, g.done.map(f => el('li', {}, what(f), el('div.sub', {}, `${f.done.yes ? '바꿈' : '바꾸지 않음'}: ${f.done.who} · ${on(f.done.at)}`), f.undo && el('div.sub', {}, `되돌림: ${f.undo.who} · ${on(f.undo.at)}`), f.last && el('div.line', {}, el('button', { onclick: act(f, 'undo') }, '되돌리기'))))) : el('p.sub', {}, '아직 없습니다.'), end);
  }
  async function call(h, to) {
    const nums = hot[h.id] ?? []; if (!to && nums.length > 1) return pickTel(h); to ??= nums[0];
    if (!practice && !(to?.n ?? h.tel)) return toast('전화번호가 없는 병원입니다.');
    if (!myCall(S.get(roomId), h.id)) {              // 내가 이미 전화 중이면 번호만 바꿔 다시 건다
      const got = await S.act('claim', h.id, !!h.retry); if (got === null) return;   // 연결 끊김은 저장소가 알린다
      if (!got) return toast('다른 곳에서 먼저 맡은 병원입니다.');
    }
    if (to) (dialed[h.id] ??= {})[to.n] = Date.now();
    const tel = to?.n ?? h.tel;
    // 구급대는 휴대폰으로 걸고 돌아온다. 상황실이 책상 전화로 걸 때는 묻지 않는다
    const phone = matchMedia('(pointer: coarse)').matches; if (phone || me.role === 'amb') calling.set({ room: roomId, hid: h.id, who: me.pid, at: Date.now() });
    if (real && practice && me.role === 'amb') setTimeout(askCall, 1500);
    if (real && practice) return toast(`시연 중이라 실제로 걸지 않습니다. ${to ? KIND[to.k] : '응급실 번호'} ${tel || '없음'}`);   // 연습하다 진짜 응급실로 전화가 가지 않게
    if (phone) location.href = 'tel:' + tel;
    else toast(`${to ? KIND[to.k] : '응급실 번호'} ${tel}번으로 거세요.`);
  }
  // 핫라인: 상황실이 들어온 방에서만 서버가 준다. 이 화면의 기억에만 두고 방을 나가면 지운다
  let hot = {}, hotAsked = new Set(), hotBusy = false, hotWait = 0;
  async function getHot(r, v) {
    if (!api || !r.hot || hotBusy || Date.now() < hotWait) return; const ids = v.filter(x => (x.min !== undefined || x.st || x.hit) && !hotAsked.has(x.id)).map(x => x.id).slice(0, 20); if (!ids.length) return;
    hotBusy = true; const room = roomId, got = await server('/hotline', { room, ids }); hotBusy = false; if (room !== roomId) return; if (!got) { hotWait = Date.now() + 10000; return; }
    for (const i of ids) hotAsked.add(i); for (const i of ids) if (got.tel[i]) hot[i] = got.tel[i]; else delete hot[i]; draw();
  }
  // 세부정보: 누른 사람만 받는다
  const when = s => /^\d{12}/.test(s ?? '') ? new Date(+s.slice(0, 4), s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12), +(s.slice(12, 14) || 0)) : null, day = s => { const d = when(s); return d ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''; };
  async function showInfo(x, dept) {
    const d = $('#info'), box = el('div.detail', { role: 'status' }, '받는 중…'), end = el('div.line', {}, el('button.go', { onclick: () => d.close() }, '닫기'));
    if (S.get(roomId)?.hot) end.prepend(el('button.wrong', { onclick: () => { d.close(); wrong(x); } }, '핫라인이 틀려요')); d.replaceChildren(el('h2', {}, x.name), el('p.sub', {}, `응급실 ${x.tel || '번호 없음'}`), box, end); d.dataset.id = x.id; if (!d.open) d.showModal();
    const g = await server('/info', { id: x.id }); if (d.dataset.id !== x.id || !d.open) return;
    if (!g) return box.replaceChildren(el('p.s-calling', {}, '지금 정보를 받지 못했습니다. 전화로 확인해 주세요.'), el('button', { onclick: () => showInfo(x, dept) }, '다시 받기'));
    const b = g.beds, t = when(b?.at), n = t && Math.max(0, Math.floor((Date.now() - t) / 60000)), seat = ([k, v]) => el(`li${v > 0 ? '' : '.s-no'}`, {}, `${k} `, el('b', {}, v > 0 ? `${v}자리` : v < 0 && k === '응급실' ? `자리 없음 (${-v}명 초과)` : '자리 없음'));
    const mine = m => !!dept && (m.dept === dept || m.what.includes(dept) || m.text.includes(dept)), msgs = g.msgs && [...g.msgs].sort((p, q) => mine(q) - mine(p));
    box.replaceChildren(...[
      el('h3', {}, '빈자리', t && el('span.sub', {}, ` ${n < 1 ? '방금' : n < 60 ? `${n}분 전` : day(b.at)} 숫자`)), !b ? el('p.sub', {}, '병상 정보를 받지 못했습니다.') : b.none || !b.n.length ? el('p.sub', {}, '병상 정보를 보내지 않는 병원입니다.') : el('ul.beds', {}, b.n.map(seat)), !!b?.tools?.length && el('p', {}, `쓸 수 있는 장비: ${b.tools.join(', ')}`),
      el('h3', {}, `병원 알림${msgs ? ` ${msgs.length}건` : ''}`), !msgs ? el('p.sub', {}, '알림을 받지 못했습니다.') : !msgs.length ? el('p.sub', {}, '올라온 알림이 없습니다.') : el('ul.msgs', {}, msgs.map(m => el(`li${mine(m) ? '.mine' : ''}`, {}, el('b', {}, [...new Set([m.dept, m.what])].filter(Boolean).join(' · ')), el('div', {}, m.text), m.to && el('div.sub', {}, `${day(m.to)}까지`)))),
      el('h3', {}, '중증 환자'), !g.can ? el('p.sub', {}, '중증 정보를 받지 못했습니다.') : !g.can.yes.length && !g.can.no.length ? el('p.sub', {}, '병원이 적은 정보가 없습니다.') : el('div', {}, g.can.no.length > 0 && el('p.s-no', {}, `불가능: ${g.can.no.join(', ')}`), g.can.yes.length > 0 && el('p', {}, `가능: ${g.can.yes.join(', ')}`)),
      el('p.sub', { style: 'margin-top:12px' }, '병원이 보낸 정보라 실제와 다를 수 있습니다. 전화로 확인해 주세요.')].filter(Boolean));
  }
  function row(x, r) {
    const c = x.call, p = c && r.people[c.pid], caller = p ? `${p.name} · ${p.org}` : c?.by, mayI = L.mayTouch(c, S.self()),   // 좁은 화면에서 잘려도 누가 걸었는지 보이게 이름부터
      btn = (cls, t, f, more) => el('button' + cls, { onclick: f, 'data-f': x.id + t, ...more }, t);
    const why = x.st === 'no' ? L.whyText(L.lastLog(r, x.id)) : '';
    const act = !x.st ? [btn('.go', '내가 전화', () => call(x), { 'aria-label': `${x.name} 내가 전화합니다` }), x.hit && x.min === undefined && !x.wait && !x.noRoad && btn('.other', '시간 보기', () => S.act('time', x.id), { 'aria-label': `${x.name} 소요시간 보기` })].filter(Boolean)
      : x.st === 'calling' ? (mayI ? [btn('.no', '수용 불가', () => refuse(x.id)), btn('.yes', '수용 가능', () => accept(x.id)), hot[x.id]?.length > 1 && btn('.other', '다른 번호', () => pickTel(x), { 'aria-label': `${x.name} 다른 번호로 걸기` })].filter(Boolean) : [])
      : [x.st === 'no' && (x.soon || x.last) && btn('.go.other', '다시 전화', () => recall(x), { 'aria-label': `${x.name} 다시 전화합니다` }), mayI && x.st === 'no' && btn('.why', why ? '이유 고치기' : '이유 넣기', () => askWhy(x.id)), mayI && btn('', '고치기', () => dialog(`${x.name} 결과를 고칠까요?`, '미전화 상태로 돌아가 다시 전화할 수 있습니다. 고친 기록은 남습니다.', [['취소'], ['고치기', () => { undid.add(x.id); S.act('reopen', x.id).then(ok => { if (!ok) undid.delete(x.id); }); }, 'go']]))];
    const tags = [x.hit && ['hit', '찾은 병원'], why && ['why', why], x.mine && ['mine', '내 담당'], x.out && ['out', '반경 밖'], x.off && ['out', '꺼 둔 등급'], x.isNew && ['new', '새로 들어옴'], x.fit && ['fit', `${r.dept} 등록`], r.dept && !x.depts.length && ['', '과목 정보 없음']].filter(Boolean);
    return el(`li.h.${x.st}.${x.dim && !x.hit ? 'dim' : ''}.${x.hit ? 'hit' : ''}`, { 'data-id': x.id }, el('div.num', {}, x.no ? String(x.no) : '-'),
      el('div.info', {}, el('div.name', { title: x.full }, x.name),
        el('div.meta', {}, el('b', {}, x.min === undefined ? (x.noRoad ? '차로 못 감' : x.wait ? '시간 확인 중' : '시간 미확인') : `${x.min}분${real && !live ? '(가짜)' : ''}`), ` · ${x.km === undefined ? (x.noRoad ? '헬기 확인' : x.wait ? '거리 확인 중' : x.hit ? `직선 ${Math.round(x.d)}km` : '거리 미확인') : `도로 ${x.km < 10 ? x.km.toFixed(1) : Math.round(x.km)}km`} · ${x.sido}${L.LEVEL[x.lv] ? ` ${L.LEVEL[x.lv]}` : ''}`),
        el('div.meta.tel', {}, `☎ ${x.tel || '번호 없음'}`, hot[x.id] && el('b', {}, el('span.dot', {}, ' · '), `핫라인 ${hot[x.id][0].n}`, hot[x.id].length > 1 && el('span.plus', {}, ` 외 ${hot[x.id].length - 1}개`))), el('div.meta.by', {}, c && `${time(c.at)} ${caller}`), el('div.tags', {}, tags.map(([k, t]) => el('span.tag.' + k, {}, t)))), el('div.side', {}, el('div.st', {}, x.st === 'no' ? '✕ 수용 불가' : x.st === 'yes' ? '★ 수용 가능' : x.st === 'calling' ? '전화 중' : '미전화'), !!api && btn('.det', '세부정보', () => showInfo(x, r.dept), { 'aria-label': `${x.name} 세부정보` })), el('div.act', {}, act));
  }
  // 카카오맵을 못 쓸 때의 그림. 크기와 방향은 실제 비율
  function plainMap(r, rings, v) {
    const cos = Math.cos(r.calc.lat * Math.PI / 180), top = rings.at(-1).km, z = (top < 1000 ? top : Math.max(50, ...v.map(x => x.d))) / 50, pos = p => [(p.lon - r.calc.lon) * 111.195 * cos / z, -(p.lat - r.calc.lat) * 111.195 / z];
    const g = el('svg', { viewBox: '-56 -56 112 112', role: 'img', 'aria-label': '구급차 중심 반경 원과 병원 위치' });
    const drawn = rings.filter(o => o.km < 1000); for (const o of [...drawn].reverse()) g.append(el('circle.ring.' + o.state, { r: o.km / z }));
    for (const x of [...v].reverse()) { const [a, b] = pos(x); if (Math.hypot(a, b) > 55) continue; const t = el('text'); t.textContent = x.no ?? ''; g.append(el(`g.pin.lv${x.lv ?? 0}.${x.st}`, { transform: `translate(${a.toFixed(2)} ${b.toFixed(2)})`, onclick: () => show(x.id) }, x.st === 'yes' ? el('path.star', { d: 'M0.00 -5.00L1.53 -2.10L4.76 -1.55L2.47 0.80L2.94 4.05L0.00 2.60L-2.94 4.05L-2.47 0.80L-4.76 -1.55L-1.53 -2.10z' }) : el('circle', { r: x.no ? 2.7 : 1.8 }), t)); }
    for (const o of drawn) { const t = el('text.rt.' + o.state, { y: -o.km / z + 1 }); t.textContent = `${o.km}km`; g.append(t); }
    const [a, b] = pos(r.amb); g.append(el('path.amb', { d: 'M0-3 2.4 2.4 0 1.2-2.4 2.4Z', transform: `translate(${a.toFixed(2)} ${b.toFixed(2)})` }));
    return g;
  }
  let K = null; loadKakao().then(k => { K = k; if (!k) toast('카카오맵을 불러오지 못해 그림으로 보여 줍니다.'); if (k && roomId) draw(); });
  function drawMap(r, v) {
    const rings = L.rings(r, H, V());
    if (K) (shell.kmap ??= makeMap(K, shell.map, show))(r, rings, v); else shell.map.replaceChildren(plainMap(r, rings, v));
    const now = rings.find(o => o.state === 'open'), last = rings.at(-1);
    const kind = graded && lv.length < 4 ? [1, 2, 3, 4].filter(x => lv.includes(x)).map(x => L.LEVEL[x]).join('·') : '병원', where = o => o.km === 1000 ? '전국' : `${o.km}km 안`;
    shell.state.textContent = now ? `지금 ${where(now)}${now.km === 1000 ? '에서' : '을'} 찾는 중 · ${kind} ${now.n}곳 중 ${now.no}곳 수용 불가` : last.state === 'full' ? `${where(last)} ${kind}${/센터$/.test(kind) ? '가' : '이'} 모두 수용 불가입니다` : `${where(last)}에 ${kind}${/센터$/.test(kind) ? '가' : '이'} 없습니다`;
    if (S.offline()) shell.state.textContent = '연결이 끊겨 지금 상태가 아닐 수 있습니다';
    shell.state.classList.toggle('bad', !now || S.offline());
  }
  function show(id) { tab = 'list'; draw(); const n = shell.rows.get(id)?.n; if (!n) return; n.scrollIntoView({ block: 'center' }); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 1500); }
  function drawList(r, v) {
    // 가까운 곳을 모두 돌았으면 다시 걸 곳을 목록 위에 알린다. 새로 걸 곳이 하나도 없으면 나머지 수용 불가에도 '다시 전화'를 보인다
    const p = L.recommend(v), a = p.again && !v.some(x => x.st === 'yes') ? p.x : null, none = !L.nextCall(v); for (const x of v) x.last = none;
    const asig = a && JSON.stringify([a.id, refused(r, a)]); if (shell.asig !== asig) { shell.asig = asig; shell.again.hidden = !a; shell.again.replaceChildren(...(a ? [el('div.grow', {}, el('b', {}, `다시 전화해 볼 병원: ${a.name}`), el('div.sub', {}, `가까운 병원을 모두 전화했습니다. ${refused(r, a)}`)), el('button.go', { onclick: () => recall(a) }, '다시 전화')] : [])); }
    // 이름으로 찾은 병원은 멀어도 맨 위에 올리고, 나머지 목록은 그 아래에 그대로 둔다
    const q = shell.q.value.trim(), { found, n } = L.search(r, H, S.self(), S.clock(r), q, v, V()), ids = new Set(found.map(x => x.id)); shell.wipe.hidden = !shell.q.value; shell.qn.hidden = !q;
    shell.qn.textContent = !n ? '찾는 병원이 없습니다. 이름의 일부만 적어 보세요.' : `찾은 병원 ${n}곳${n > found.length ? ` 중 가까운 ${found.length}곳` : ''}을 맨 위에 보여 줍니다.`;
    if (n && n <= 10) getHot(r, found); v = [...found, ...v.filter(x => !ids.has(x.id))];
    // 바뀐 줄만 새로 그려 누르는 도중 버튼이 사라지지 않게 한다
    const focus = document.activeElement?.dataset?.f, live = new Set(v.map(x => x.id));
    for (const [id, o] of shell.rows) if (!live.has(id)) { o.n.remove(); shell.rows.delete(id); }
    v.forEach((x, i) => {
      const sig = JSON.stringify([x.no, x.min, x.d.toFixed(0), x.call, x.mine, x.dim, x.isNew, x.out, x.wait, x.km, hot[x.id], L.whyText(L.lastLog(r, x.id)), x.soon, x.last, x.hit, x.off, x.failed]); let o = shell.rows.get(x.id);
      if (o?.sig !== sig) { const n = row(x, r); o?.n.replaceWith(n); shell.rows.set(x.id, o = { n, sig }); }
      if (shell.ul.children[i] !== o.n) shell.ul.insertBefore(o.n, shell.ul.children[i] ?? null);
    });
    if (focus && document.activeElement === document.body) document.querySelector(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
    const left = v.filter(x => !x.out && x.min === undefined && x.st !== 'no' && !x.wait && !x.noRoad).length;
    shell.more.hidden = !left; shell.more.textContent = `다음 ${Math.min(L.C.MORE_N, left)}곳 시간 보기 (시간 미확인 ${left}곳)`;
    shell.info.textContent = r.dept ? `번호는 소요시간 순서입니다. '${r.dept} 등록'은 과목이 있다는 뜻이며 지금 진료된다는 뜻은 아닙니다.` : '번호는 소요시간 순서입니다.';
  }
  function drawArea(r) {
    const people = Object.values(r.people), can = L.canAssign(r, me), joined = !!L.stage(r).join, cov = L.coverage(r, H, V()), room = `${r.sido} 구급상황관리센터`, away = !people.some(p => p.org === room);
    shell.area.replaceChildren(el('p.sub', {}, can ? '권역마다 맡을 참가자를 누르세요. 한 권역을 여러 명이 맡아도 됩니다.' + (away ? ` ${room}은 이 방에 들어오면 누를 수 있습니다.` : '') : joined ? '중앙 구급상황관리센터가 합류해 담당을 지정합니다.' : me.role === 'chief' ? `지금은 ${r.sido} 구급상황관리센터가 지정합니다. '지원 시작'을 누르면 중앙 구급상황관리센터가 지정합니다.` : `담당은 ${r.sido} 구급상황관리센터가 지정합니다.`),
      ...cov.map(c => el(`div.area.${c.state}`, {}, el('strong', {}, `${c.area} · 병원 ${c.n}곳`), L.AREAS[c.area]?.length > 1 && el('span.sub', {}, ` ${L.AREAS[c.area].join('·')}`), c.state === 'none' ? el('p.s-calling', {}, '미배정: 전화할 사람이 없습니다') : c.state === 'many' && el('p.sub', {}, `${c.pids.length}명이 함께 맡습니다`),
        el('div.line', {}, can ? people.map(p => { const on = c.pids.includes(p.pid); return el('button.chip', { 'aria-pressed': String(on), 'data-f': c.area + p.pid, onclick: () => S.act('assign', c.area, p.pid, !on) }, `${p.org} ${p.name}`); }).concat(away ? el('button.chip', { disabled: true }, `${room} (아직 안 들어옴)`) : []) : c.pids.map(p => `${r.people[p].org} ${r.people[p].name}`).join(', ')))),
      el('h2', { style: 'margin-top:14px' }, '담당 변경 기록'), r.assignLog.length ? el('ul.log', {}, [...r.assignLog].reverse().map(a => el('li', {}, `${time(a.at)} ${a.by}: ${a.area} 담당 ${a.on ? '지정' : '해제'} → ${a.to}`))) : el('p.sub', {}, '아직 없습니다.'));
    const bad = cov.filter(c => c.state === 'none').length, t = tabOf('area'); badge(t, '담당', bad, `맡은 사람이 없는 권역 ${bad}곳`);
  }
  function drawStage(r) {
    const s = L.stage(r), can = a => L.canMark(r, a, me);
    // 50km 안이 다 안 되면 중앙 구급상황관리센터를 부르라고 알린다. 넘기는 것은 사람이 누른다
    const stuck = can('help') && L.rings(r, H, { ...V(), km: [50] })[0].state !== 'open';
    const sig = JSON.stringify([s, stuck, ago(s.help?.at ?? r.made), s.ncall && ago(s.ncall.at), me.pid]); if (shell.stageSig === sig) return; shell.stageSig = sig;
    // 중앙응급의료상황실은 요청받은 방만 보인다. 그래서 먼저 서버가 그쪽 목록에 이 방을 올리고 나서 요청을 적는다
    const send = async act => { const share = on => !own || !api ? { ok: true } : tell('/invite', { room: roomId, on }); if (act === 'ncall') { const g = await share(true); if (!g.ok) { toast(g.error); return null; } } const ok = await S.act('mark', act); if (act === 'ncancel' && ok) share(false); return ok; };
    const press = (act, t, cls = '') => can(act) && el('button' + cls, { 'data-f': 'step' + act, onclick: async () => { if (await send(act) === false) toast('이미 다른 사람이 눌렀거나 누를 수 없습니다.'); } }, t);
    const dot = (on, t, sub) => el(`li.${on ? 'on' : ''}`, {}, el('b', {}, t), sub && el('span.sub', {}, sub)), when = x => x && `${time(x.at)} ${x.by}`;
    shell.stage.replaceChildren(...[el('ol.flow', {}, dot(true, '구급대 요청', `${time(r.made)} ${r.unit}`), dot(s.take, '시도 처리', when(s.take)), dot(s.help, '중앙구급 지원 요청', when(s.help)), dot(s.join, '중앙구급 합류', when(s.join))),
      stuck && el('p.s-calling', {}, `50km 안에 받아 줄 병원이 없습니다. 중앙 구급상황관리센터나 중앙응급의료상황실에 지원을 요청하세요.`),
      (s.ncall || s.njoin) && el('p.nemc', {}, el('b', {}, '중앙응급의료상황실 '), s.njoin ? `합류 · ${when(s.njoin)}` : `지원 요청 중 · ${ago(s.ncall.at)} · ${s.ncall.by}`),
      el('div.line', {}, press('take', '우리가 처리', '.go'), press('help', '중앙 구급상황관리센터 지원 요청', stuck || s.take ? '.go' : ''), press('ncall', '중앙응급의료상황실 지원 요청', stuck || s.take ? '.go' : ''), press('cancel', '중앙 구급상황관리센터 요청 취소'), press('ncancel', '중앙응급의료상황실 요청 취소'), press('join', '지원 시작', '.go'), press('njoin', '지원 시작', '.go'))].filter(Boolean));
  }
  function drawGps(r) {
    const { acc, at } = r.amb, mine = r.owner === S.self().pid, old = acc !== undefined && S.clock(r) - at > L.GPS_OLD_MS, n = Math.floor((S.clock(r) - at) / 60000);
    const err = mine && gps.error, sig = JSON.stringify([acc, old, n, err]); if (shell.gpsSig === sig) return; shell.gpsSig = sig;
    shell.gps.replaceChildren(...[acc === undefined ? el('p.sub', {}, '구급차 위치: 시험용 위치(실제 아님)') : el('p' + (old || acc > 500 ? '.s-calling' : '.sub'), {}, `구급차 위치: 실제 위치 · 오차 약 ${acc < 1000 ? `${acc}m` : `${(acc / 1000).toFixed(1)}km`} · ${n < 1 ? '방금' : `${n}분 전`}`),
      old && el('p.s-calling', {}, mine ? '새 위치를 보내지 못하고 있습니다.' : '새 위치가 오지 않습니다. 구급대 휴대폰 화면이 꺼졌거나 앱이 닫혔을 수 있습니다.'), err && el('p.s-calling', {}, err), (err || (old && mine)) && el('button', { onclick: () => { gps.now(); toast('위치를 다시 찾습니다.'); } }, '위치 다시 받기')].filter(Boolean));
    if (shell.move) shell.move.hidden = acc !== undefined;    // 실제 위치를 쓰는 방에서는 이동 연습을 감춘다
  }
  // 탭 이름 옆의 숫자. 휴대폰에서도 한 줄에 들어가게 짧게 쓰고, 뜻은 읽어 주는 이름에 적는다
  function badge(t, name, n, says) { const sig = name + n; if (t.dataset.sig === sig) return; t.dataset.sig = sig; t.replaceChildren(name, ...(n ? [el('b.cnt', {}, n > 99 ? '99+' : String(n))] : [])); if (n) t.setAttribute('aria-label', `${name}, ${says}`); else t.removeAttribute('aria-label'); }
  const tabOf = k => shell.tabs.find(t => t.dataset.k === k);
  // 다른 사람이 환자 정보를 새로 적었으면 탭에 점을 찍는다
  function drawPt(r) {
    shell.pt.draw(r); const at = Math.max(0, ...[...Object.values(r.pt ?? {}), ...(r.vital ?? [])].filter(x => x.pid !== S.self().pid).map(x => x.at)), key = 'hosp-pt-' + roomId; if (tab === 'pt' && !document.hidden) sessionStorage.setItem(key, at);
    const news = at > Number(sessionStorage.getItem(key) ?? 0), t = tabOf('pt'); t.textContent = news ? '환자 ●' : '환자'; t.classList.toggle('has', news); if (news) t.setAttribute('aria-label', '환자 (새로 적은 것 있음)'); else t.removeAttribute('aria-label');
  }
  setInterval(() => shell?.pt.retry(), 5000);
  function drawRest(r) {
    const stick = shell.msgs.scrollTop + shell.msgs.clientHeight >= shell.msgs.scrollHeight - 8;
    const seat = Object.keys(r.people);   // 들어온 차례로 색을 정해 모두의 화면에서 같은 색이 된다
    shell.msgs.replaceChildren(...r.chat.map(c => el('li', { class: `p${Math.max(0, seat.indexOf(c.pid)) % 8}` }, el('span.sub', {}, `${time(c.at)} ${c.by} `), c.photo ? el('button.pic', { onclick: () => seePhoto(c) }, '사진 보기') : c.text))); if (stick) shell.msgs.scrollTop = 1e9;
    if (tab === 'chat' && !document.hidden) markRead(r);
    const news = unread(r), t = tabOf('chat'); badge(t, '채팅', news, `새 글 ${news}개`); t.classList.toggle('has', news > 0);
    shell.logs.replaceChildren(el('div.line', {}, el('p.sub.grow', {}, '버튼을 누른 기록이며 실제 통화 여부의 증명이 아닙니다.'), me.admin && el('button.go', { onclick: report }, '이송지연 보고서 만들기'), el('button', { onclick: save, disabled: !r.log.length }, '엑셀용 파일 받기')),
      el('ul.log', {}, [...r.log].reverse().map(l => el('li', {}, `${H.find(h => h.id === l.hid).name} · ${l.org} ${l.name} · 전화 ${time(l.pressed)} · ${l.result ? `${L.RES[l.result]} ${time(l.ended)}${L.whyText(l) && ` (${L.whyText(l)})`}` : '결과 없음'}${l.reopened ? ` · ${time(l.reopened)} 고침` : ''}`))));
    shell.logs.append(el('h2', { style: 'margin-top:14px' }, '처리 단계 기록'), el('ul.log', {}, el('li', {}, `${time(r.made)} ${r.unit}: 병원 선정 요청`), (r.steps ?? []).map(s => el('li', {}, `${time(s.at)} ${s.by}: ${L.STEP[s.act]}`))));
    if (shell.drive) { shell.drive.textContent = driving ? '멈추기' : '계속 이동'; shell.calls.textContent = `길찾기 호출 ${r.calls}회 · 위치 계산 ${time(r.calc.at)} (1km 이동을 1분으로 계산)`; }
  }

  let held = false, late = false;                    // 손가락이 눌려 있는 동안에는 화면을 바꾸지 않는다
  function draw() {
    if (held) { late = true; return; }
    if (!roomId) return drawHome();
    const r = S.get(roomId);
    if (asking && !myCall(r, asking)) { asking = ''; $('#ask').close(); }   // 목록에서 이미 눌렀거나 상황실이 고쳤다
    if (!r) { toast('방이 닫혔습니다.'); return leave(); }
    if (!r.calc) return;
    if (!shell) build(r);
    const more = L.grow(r, H, V(), pick().off);
    if (more.length) { pick().km.push(...more); toast(`켜 둔 반경에 갈 수 있는 병원이 없어 ${kmName(more.at(-1))}까지 넓혔습니다.`); setTimeout(() => S.poke()); }
    for (const b of shell.lv) b.setAttribute('aria-pressed', String(lv.includes(shell.lv.indexOf(b) + 1)));
    for (const b of shell.km) b.setAttribute('aria-pressed', String(pick().km.includes(KMS[shell.km.indexOf(b)])));
    const v = L.rows(r, H, S.self(), S.clock(r), order, V()); order = v.map(x => x.id);
    drawMap(r, v); drawList(r, v); getHot(r, v); drawArea(r); drawStage(r); drawGps(r); drawPt(r); drawRest(r); tellYes(r, v);
    for (const t of shell.tabs) t.setAttribute('aria-selected', String(t.dataset.k === tab));
    for (const k in shell.pages) shell.pages[k].hidden = k !== tab;
  }
  const release = () => { clearTimeout(release.t); held = false; if (late) { late = false; draw(); } };
  addEventListener('pointerdown', () => { held = true; clearTimeout(release.t); release.t = setTimeout(release, 1500); }, true);   // 뗀 신호가 안 오는 경우(선택 상자) 대비
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(release), true);
  addEventListener('hashchange', openLink);
  const opt = { H, route, KEY, who: () => me, draw, toast, view: V, server, listKey: () => passes()[place()]?.list };
  S = relay?.db ? liveStore({ ...opt, db: relay.db }) : localStore(opt);

  $('#what').textContent = real ? `실제 병원 ${H.length}곳(국립중앙의료원, ${real.at} 받음) · ${live ? '소요시간은 카카오 길찾기' : '소요시간은 가짜'}${relay?.db ? (!practice || globalThis.HOSP ? '' : ' · 실시간 공유 시험(이 컴퓨터 안)') : ''}${relay?.sample ? ' · 핫라인은 가짜 번호' : ''}` : '가짜 병원·번호·소요시간';
  if (own && relay?.db) $('#what').append(el('button.adm', { onclick: makeAdmin({ el, api, db: relay.db, dialog: $('#admin'), ago, day: t => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${time(t).slice(0, 5)}`; } }) }, '앱 관리자'));
  const who = $('#who'); fillWho();
  $('#mine').addEventListener('click', () => { editing = 'edit'; after = null; leave(); fillWho(); });
  who.addEventListener('change', () => { after = null; if (who.value === 'new') { editing = 'new'; leave(); fillWho(); } else choose(find(who.value)); });
  $('#yes').addEventListener('close', e => { if (e.target.open) return; e.target.replaceChildren(); if (!newsAt || !Object.keys(news).length) return; sawYes(newsAt.id, newsAt.h); news = {}; newsAt = null; });
  $('#photo').addEventListener('close', e => { if (!e.target.open) e.target.replaceChildren(); });
  $('#ask').addEventListener('close', e => { if (!e.target.open) { e.target.replaceChildren(); asking = ''; } });
  // 새로 고치면 보던 방으로, 통화 중에 앱이 닫혔으면 전화하던 방으로 돌아간다
  async function resume() {
    if (!sessionStorage.getItem('who')) { const p = (() => { try { return JSON.parse(localStorage.getItem('hosp-call')); } catch { return null; } })(), u = find(p?.who); if (u) { me = u; fillWho(); } }
    const p = calling.get(), room = sessionStorage.getItem('room') ?? p?.room; if (!room) return home();
    const why = await enter(room); if (why && !why.startsWith('연결') && p?.room === room) calling.clear();
  }
  if (!openLink()) resume();
})();
