// 저장소 2: Firebase Realtime Database(프로그램 없이 주소로만). 무엇을 허용하는지는 규칙(병원자료/firebase/규칙초안.json)이 정한다.
// 방 만들기·관리자 값·비밀번호는 중간 서버(병원자료/worker.mjs)가 맡는다. 지금은 이 컴퓨터의 공식 에뮬레이터에만 연결해 시험한다.
(function (root) {
  const CODE = { 서울: '11', 부산: '26', 대구: '27', 인천: '28', 광주: '29', 대전: '30', 울산: '31', 세종: '36', 경기: '41', 충북: '43', 충남: '44', 전남: '46', 경북: '47', 경남: '48', 제주: '50', 강원: '51', 전북: '52' };
  const NAME = Object.fromEntries(Object.entries(CODE).map(x => x.reverse())), AREA = Object.fromEntries(Object.keys(L.AREAS).map((a, i) => ['0' + (i + 1), a])), LIFE = 24 * 3600000, NOW = { '.sv': 'timestamp' };
  const isObj = v => v && typeof v === 'object';
  // 실시간 소식 한 건을 자료에 적용한다. null은 지움, 빈 칸은 부모까지 없앤다.
  function merge(tree, path, data) {
    const p = path.split('/').filter(Boolean); if (!p.length) return data;
    const o = isObj(tree) ? { ...tree } : {}, v = merge(o[p[0]] ?? null, p.slice(1).join('/'), data);
    if (v === null || (isObj(v) && !Object.keys(v).length)) delete o[p[0]]; else o[p[0]] = v;
    return Object.keys(o).length ? o : null;
  }
  const apply = (tree, kind, { path, data }) => kind === 'put' ? merge(tree, path, data) : Object.entries(data ?? {}).reduce((t, [k, v]) => merge(t, `${path}/${k}`, v), tree);
  // Firebase에 있는 모양 → 화면·계산 규칙이 쓰는 모양
  function toRoom(id, s) {
    const people = Object.fromEntries(Object.entries(s.people ?? {}).sort((a, b) => a[1].at - b[1].at).map(([pid, p]) => [pid, { pid, org: p.org, name: p.name }])), who = pid => people[pid] ? `${people[pid].org} ${people[pid].name}` : '알 수 없음';
    const r = { ...L.newRoom({ id, sido: NAME[s.sido] ?? '', unit: s.unit, dept: s.dept ?? '', amb: s.amb, owner: s.owner, now: s.made }), people, calc: s.calc ?? null, newAt: s.fresh ?? {}, hot: !!s.hot };
    for (const [h, x] of Object.entries(s.route ?? {})) if (x.min >= 0) { r.routes[h] = x.min; if (x.km >= 0) r.km[h] = x.km; } else r.fail[h] = x.at;
    for (const h in s.ask) r.ask[h] = { at: s.ask[h].at };
    for (const [h, c] of Object.entries(s.call ?? {})) r.call[h] = { ...c, by: who(c.pid) };
    for (const e of Object.values(s.log ?? {}).sort((a, b) => a.at - b.at)) {
      const last = r.log.findLast(l => l.hid === e.hid), p = people[e.pid] ?? { org: '', name: '' };
      if (e.act === 'calling') r.log.push({ hid: e.hid, org: p.org, name: p.name, pressed: e.at });
      else if (last && e.act === 'reopen') Object.assign(last, { reopened: e.at, reopenedBy: who(e.pid) });
      else if (e.act === 'why') { if (last?.result === 'no' && !last.reopened) Object.assign(last, { why: e.why, memo: e.memo ?? '' }); }
      else if (last) Object.assign(last, { ended: e.at, result: e.act, resultBy: who(e.pid) });
    }
    for (const c in s.assign) if (AREA[c]) r.assign[AREA[c]] = { ...s.assign[c] };
    r.assignLog = Object.values(s.assignLog ?? {}).sort((a, b) => a.at - b.at).map(a => ({ at: a.at, by: who(a.by), area: AREA[a.sido] ?? NAME[a.sido], to: who(a.to), on: a.on }));
    r.steps = Object.values(s.steps ?? {}).sort((a, b) => a.at - b.at).map(x => ({ at: x.at, by: who(x.pid), act: x.act }));
    r.chat = Object.entries(s.chat ?? {}).map(([k, c]) => ({ ...c, id: k })).sort((a, b) => a.at - b.at).map(c => ({ at: c.at, pid: c.pid, by: who(c.pid), text: c.text, ...(c.photo ? { photo: c.id } : {}) }));
    r.pt = Object.fromEntries(Object.entries(s.pt ?? {}).map(([k, x]) => [k, { v: x.v, at: x.at, pid: x.pid, by: who(x.pid) }])); r.vital = Object.entries(s.vital ?? {}).map(([k, x]) => ({ ...x, id: k, by: who(x.pid) })).sort((a, b) => a.at - b.at);
    return r;
  }

  function liveStore({ H, db, who, draw, toast, view: picked, server: ask, listKey }) {
    let id = '', tree = null, view = null, es = null, my = null, own = null, off = false, busy = false, list = [], offset = 0, missing = 0, heard = 0;
    const base = `hospital/rooms/`, path = p => `${base}${id}/${p}`, server = () => Date.now() + offset;
    const read = async p => { const r = await fetch(`${db}/${p}.json`, { cache: 'no-store' }); if (r.status >= 500 || r.status === 429) throw new Error('서버'); return r.ok ? r.json() : null; };   // 서버가 잠깐 아픈 것을 없는 방으로 보고 열쇠를 지우면 안 된다
    const self = () => my ? { ...who(), pid: my.pid } : who();
    const sign = (room, i) => ({ [`hospital/proof/${room}/${i.pid}`]: { k: i.k, t: NOW } });
    function lost() { if (!id || off) return; off = true; draw(); }
    // 여러 칸을 한 번에 쓴다. 규칙이 막으면 false, 연결이 안 되면 null(끊긴 것으로 표시)
    async function post(b, ms = 10000) { try { return (await fetch(`${db}/.json`, { method: 'PATCH', body: JSON.stringify(b), signal: AbortSignal.timeout(ms) })).ok; } catch { toast('연결이 끊겨 저장하지 못했습니다.'); lost(); return null; } }
    const adminKey = () => who().role === 'chief' ? 'chief' : 'boss';   // 시도 구급상황관리센터용 값과 중앙구급상황관리센터용 값은 규칙에서 할 수 있는 일이 다르다
    const send = (b, boss) => post({ ...Object.fromEntries(Object.entries(b).map(([k, v]) => [path(k), v])), ...sign(id, my), ...(boss && my.boss ? sign(id, { pid: adminKey(), k: my.boss }) : {}) });
    // 이 기기의 방별 비밀값. 이 기기에만 둔다.
    const idKey = room => `hosp-id-${room}-${who().pid}`, saved = room => { try { return JSON.parse(localStorage.getItem(idKey(room))); } catch { return null; } };
    const identity = room => { const i = saved(room) ?? { pid: newId(8), k: newId(16) }; localStorage.setItem(idKey(room), JSON.stringify(i)); return i; };
    const forget = room => localStorage.removeItem(idKey(room)), making = new Set();   // 만드는 중인 방은 아직 저장소에 없어도 목록 정리가 열쇠를 지우지 않는다

    // 처음 들어갈 때 기다리는 것. 첫 연결이 끊겨 recover가 새로 이어도 그 연결이 답한다. 15초 안에 아무 답이 없으면 null
    let opened = null;
    const first = room => new Promise(ok => { const done = v => { if (opened !== done) return; opened = null; clearTimeout(t); ok(v); }, t = setTimeout(() => done(null), 15000); opened = done; open(room); });
    function open(room) {
      es = new EventSource(`${db}/${base}${room}.json`); const mine = es; heard = Date.now();
      const on = kind => e => { if (es !== mine) return; off = false; heard = Date.now(); tree = apply(tree, kind, JSON.parse(e.data)); view = tree?.made ? toRoom(id, tree) : null; if (!view) forget(room); opened?.(!!view); draw(); tick(); };
      es.addEventListener('put', on('put')); es.addEventListener('patch', on('patch'));
      es.addEventListener('cancel', () => { if (es === mine) { es.close(); view = null; opened?.(false); draw(); } });
      es.addEventListener('keep-alive', () => { if (es === mine) heard = Date.now(); });
      es.onerror = () => { if (es === mine) lost(); };
    }
    // 끊기면 3초마다 살펴보고, 다시 되면 방 전체를 새로 받는다
    async function recover() {
      if (!id || !es) return; if (!off && Date.now() - heard > api.QUIET_MS) lost(); if (!off) return;
      const room = id; try { await fetch(`${db}/${path('made')}.json`, { cache: 'no-store', signal: AbortSignal.timeout(2500) }); } catch { return; }
      if (room === id && off) { es.close(); open(room); }
    }
    setInterval(recover, 3000); addEventListener('offline', lost); addEventListener('online', recover);
    const isOwner = () => view?.owner === my?.pid;
    // 소요시간·위치 계산. 방을 만든 구급대 기기가 하고, 그 기기가 10초 넘게 답이 없으면 다른 참가자가 빠진 것만 채운다.
    async function tick() {
      if (busy || !view || off || Date.now() < (own?.pause ?? 0)) return;
      busy = true;
      try {
        const r = view, room = id, now = server() + own.skew, c = { ...r, routes: { ...r.routes }, fail: Object.fromEntries(Object.entries(r.fail).map(([h, t]) => [h, t + own.skew])), ask: {}, newAt: {}, wipe: false, seen: own.seen, calc: r.calc && { ...r.calc } };
        if (isOwner()) {
          c.amb = own.pos; c.routeAt = own.routeAt; if (c.calc) c.calc.at = own.calcAt ?? now;
          L.update(c, H, now, null, picked());
          if (!r.calc || c.calc.at !== (own.calcAt ?? now)) {
            own.calcAt = c.calc.at; const fresh = Object.keys(c.newAt).filter(h => !tree.fresh?.[h]);
            if (!await send({ calc: { lat: c.calc.lat, lon: c.calc.lon, at: NOW }, ...Object.fromEntries(fresh.map(h => [`fresh/${h}`, NOW])) })) throw 0;
          }
          own.calcAt ??= now; own.routeAt = c.routeAt;
        } else {
          if (!r.calc && server() - r.made < 60000) return;   // 주인이 1분 넘게 계산하지 않으면 만든 자리에서 다른 참가자가 계산한다
          c.calc ??= { ...r.amb }; c.calc.at = now; c.routeAt = { ...c.calc }; L.update(c, H, now, null, picked());
          if (!Object.keys({ ...c.ask, ...r.ask }).length) { missing = 0; return; }
          missing ||= Date.now() + Math.random() * 4000; if (Date.now() - missing < 10000) return; missing = 0;
        }
        const ids = [...new Set([...Object.keys(c.ask), ...Object.keys(r.ask)])].slice(0, 20); if (!ids.length) return;
        const { min, km } = await askRoutes({ lat: c.calc.lat, lon: c.calc.lon }, ids, toast); own.calls += ids.length;
        if (room !== id || !view) return;
        const b = {}; for (const h of ids) { b[`route/${h}`] = { min: min[h] ?? -1, ...(km[h] >= 0 ? { km: km[h] } : {}), pid: my.pid, at: NOW }; if (tree.ask?.[h]) b[`ask/${h}`] = null; }
        if (c.wipe) for (const h in tree.route) if (!ids.includes(h)) b[`route/${h}`] = null;   // 옛 자리에서 잰 시간은 새 답과 함께 지운다
        if (!await send(b)) throw 0;
      } catch { if (own) own.pause = Date.now() + 10000; } finally { busy = false; }
    }
    setInterval(tick, 3000);

    // 목록은 3초마다 방 번호만, 내용은 처음과 30초마다, 요청 단계와 채팅은 6초마다 받는다(무료 저장소는 하루 받는 양이 정해져 있다)
    const strict = async p => { const r = await fetch(`${db}/${p}.json`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(p); return r.json(); };
    let known = new Map(), knownKey = '';
    async function adminList() {
      const key = listKey(); if (!key) return []; if (key !== knownKey) { known = new Map(); knownKey = key; }
      const ids = Object.keys(await strict(`hospital/index/${key}`) ?? {}), now = Date.now(), old = known;
      for (const i of old.keys()) if (!ids.includes(i)) old.delete(i);
      await Promise.all(ids.map(async i => {
        const k = old.get(i);
        if (!k || now - k.full >= 30000) { const s = await strict(base + i).catch(() => undefined); if (s?.made) old.set(i, { s, full: now, step: now }); else if (s === null) { old.delete(i); fetch(`${db}/hospital/index/${key}/${i}.json`, { method: 'DELETE' }).catch(() => {}); } else if (s === undefined && k && server() - k.s.made >= LIFE) old.delete(i); }
        else if (now - k.step >= 5000) { const got = await Promise.all(['steps', 'chat'].map(x => strict(`${base}${i}/${x}`))).catch(() => null); if (got) old.set(i, { ...k, s: { ...k.s, steps: got[0] ?? undefined, chat: got[1] ?? undefined }, step: now }); }
      }));
      return [...old].map(([i, k]) => toRoom(i, k.s));
    }
    async function refresh() {                       // 방 목록. 구급대는 이 기기가 만든 방만, 관리자는 비밀번호로 받은 자리의 목록
      if (id) return; const me = who(); let next;
      try {
        if (me.role === 'amb') {
          const mine = Object.keys(localStorage).map(k => /^hosp-id-([0-9a-f]{36})-(.+)$/.exec(k)).filter(m => m?.[2] === me.pid && !making.has(m[1])).map(m => m[1]);
          next = (await Promise.all(mine.map(async i => { const s = await read(base + i); if (!s?.made) { localStorage.removeItem(`hosp-id-${i}-${me.pid}`); return null; } return toRoom(i, s); }))).filter(Boolean);
        } else next = await adminList();
      } catch { return; }
      if (id || me !== who()) return; const was = JSON.stringify(list); list = next; if (JSON.stringify(list) !== was) draw();
    }
    setInterval(refresh, 3000); setTimeout(refresh);

    const pics = new Map();                          // 한 번 받은 사진. 방을 나가면 버린다
    const event = (hid, act) => ({ [`log/${newId(8)}`]: { hid, pid: my.pid, act, at: NOW } });
    const give = (area, pid, on) => { const code = Object.keys(AREA).find(c => AREA[c] === area); return { [`assign/${code}/${pid}`]: on || null, [`assignLog/${newId(8)}`]: { sido: code, to: pid, on, by: my.pid, at: NOW } }; };
    const acts = {
      claim: (hid, again) => (again ? view.call[hid]?.st === 'no' : !view.call[hid]) && send({ [`call/${hid}`]: { st: 'calling', pid: my.pid, at: NOW, ...(again ? { again: true } : {}) }, ...event(hid, 'calling') }),
      result: (hid, st) => L.mayTouch(view.call[hid], self()) && send({ [`call/${hid}`]: { st, pid: view.call[hid].pid, at: NOW }, ...event(hid, st) }, true),
      reopen: hid => L.mayTouch(view.call[hid], self()) && send({ [`call/${hid}`]: null, ...event(hid, 'reopen') }, true),
      why: (hid, codes, memo) => view.call[hid]?.st === 'no' && L.mayTouch(view.call[hid], self()) && send({ [`log/${newId(8)}`]: { hid, pid: my.pid, act: 'why', why: codes, ...(memo && codes.includes('z') ? { memo } : {}), at: NOW } }, true),
      assign: (area, pid, on) => L.canAssign(view, who()) && send(give(area, pid, on), true),
      mark: act => { if (!L.canMark(view, act, who())) return false; const a = L.autoArea(view, act); return send({ [`steps/${newId(8)}`]: { pid: my.pid, act, at: NOW }, ...(act === 'join' ? { joined: my.pid } : {}), ...(a ? give(a, my.pid, true) : {}) }, true); },
      chat: text => send({ [`chat/${newId(8)}`]: { pid: my.pid, text, at: NOW } }),
      pt: b => send(Object.fromEntries(Object.entries(b).map(([k, v]) => [`pt/${k}`, { v, pid: my.pid, at: NOW }]))), vital: x => send({ [`vital/${newId(8)}`]: { ...x, pid: my.pid, at: NOW } }), unvital: i => send({ [`vital/${i}`]: null }),   // 환자 탭
      // 사진은 방과 다른 자리에 두고 채팅 한 줄과 함께 올린다. 올리는 데 1분까지 기다린다
      photo: data => { const i = newId(8), at = `hospital/photo/${id}/${i}`; pics.set(i, data); return post({ [path(`chat/${i}`)]: { pid: my.pid, text: '사진', photo: true, at: NOW }, [at]: data, ...sign(id, my) }, 60000).then(ok => { if (!ok) pics.delete(i); return ok; }); },
      more: async order => { const ids = L.nextIds(view, H, self(), order, server(), picked()); if (!ids.length) return 0; return await send(Object.fromEntries(ids.map(h => [`ask/${h}`, { pid: my.pid, at: NOW }]))) ? ids.length : 0; },
      time: hid => send({ [`ask/${hid}`]: { pid: my.pid, at: NOW } }),   // 검색한 병원 한 곳의 시간
      place: p => { own.pos = { lat: p.lat, lon: p.lon }; return send({ amb: { ...own.pos, acc: p.acc, at: NOW } }); },
      step: heading => { L.move(own.pos, heading); own.skew += 60000; return send({ amb: { ...own.pos, at: NOW } }); },
    };
    return {
      self, clock: server, offline: () => off, chatNote: '6시간이 지나면 화면에서 가리고, 방을 닫으면 지웁니다.',
      get: room => { if (room !== id || !view || server() - view.made >= LIFE) return null; const r = { ...view, calc: view.calc ?? { lat: view.amb.lat, lon: view.amb.lon, at: view.made }, chat: [...view.chat], calls: own.calls }; L.expire(r, server()); return r; },
      list: () => list,
      async create({ dept, at }) {
        const me = who(), room = newId(18), i = identity(room);
        making.add(room); let ok = false; try { ok = !!await ask('/create', { room, unit: me.org, dept, pid: i.pid, k: i.k, amb: at }); } finally { making.delete(room); }   // 관리자 값은 서버가 붙인다. 구급대 기기는 모른다
        if (!ok) forget(room); return ok ? room : '';
      },
      // 누를 때만 받는다. 없거나 6시간이 지났으면 ''
      async photo(i) { if (pics.has(i)) return pics.get(i); const room = id, r = await fetch(`${db}/hospital/photo/${room}/${i}.json`, { cache: 'no-store', signal: AbortSignal.timeout(30000) }); if (r.status >= 500) throw new Error('서버'); const v = r.ok ? await r.json() : null; if (typeof v !== 'string') return ''; if (room === id) pics.set(i, v); return v; },
      invited() {},
      async enter(room) {
        const me = who(); let s; try { s = await read(base + room); } catch { return '연결이 안 돼 방을 열지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; }   // 연결이 안 된 것을 닫힌 방으로 보고 이 기기의 비밀값을 지우면 안 된다
        if (!s?.made) { forget(room); return '없거나 닫힌 방입니다.'; }
        if (me.role === 'deputy' && s.sido !== CODE[me.sido]) return '이 방을 볼 수 없습니다.';
        const saw = saved(room); if (me.admin && !saw?.boss) {   // 관리자 값은 처음 들어갈 때 한 번 받아 이 기기에 둔다
          const got = await ask('/key', { room }); if (!got?.key) { if (!saw) forget(room); return '방을 열 권한을 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; }
          localStorage.setItem(idKey(room), JSON.stringify({ ...identity(room), boss: got.key }));
        }
        id = room; my = identity(room); missing = 0;
        if (!s.people?.[my.pid]) {
          // 만든 기기는 비밀값을 이미 등록했다
          if (!await post({ ...(s.owner === my.pid ? {} : { [`hospital/key/${room}/${my.pid}`]: my.k }), [path(`people/${my.pid}`)]: { org: me.org, name: me.name, at: NOW }, ...sign(room, my) })) { this.leave(); return '방에 들어가지 못했습니다.'; }
          const at = await read(path(`people/${my.pid}/at`)).catch(() => null); if (at) offset = at - Date.now();
        }
        own = { pos: { lat: s.amb.lat, lon: s.amb.lon }, skew: 0, calls: 0, routeAt: s.route && s.calc ? { ...s.calc, at: server() } : null, seen: Object.fromEntries([...Object.keys(s.fresh ?? {}), ...(s.calc ? H.filter(h => L.distKm(s.calc, h) <= 50).map(h => h.id) : [])].map(h => [h, 1])) };
        const up = await first(room); if (!up) { this.leave(); return up === null ? '연결이 안 돼 방을 열지 못했습니다. 잠시 뒤 다시 눌러 주세요.' : '없거나 닫힌 방입니다.'; }
        return '';
      },
      // 전화하고 돌아왔을 때: 멈춘 동안 연결이 살아 있었는지 알 수 없으니 바로 새로 받는다
      wake() { if (id && es && !off) { es.close(); open(id); } else recover(); },
      poke: () => tick(),
      leave() { opened = null; pics.clear(); known.delete(id); es?.close(); es = null; id = ''; tree = view = my = own = null; off = false; setTimeout(refresh); },
      reset() { list = []; known = new Map(); setTimeout(refresh); },
      act: async (name, ...a) => { if (!view) return false; if (off) { toast('연결이 끊겨 있어 저장하지 못합니다. 다시 연결되면 눌러 주세요.'); return null; } return acts[name](...a); },
      async close(room) {
        const people = Object.keys(tree?.people ?? {}), i = my, sido = NAME[tree?.sido]; if (room !== id || !await post({ [base + room]: null, ...sign(room, i), ...(i.boss ? sign(room, { pid: adminKey(), k: i.boss }) : {}) })) return toast('방을 닫지 못했습니다.'); ask('/closed', { room, sido }); fetch(`${db}/hospital/photo/${room}.json`, { method: 'DELETE' }).catch(() => {});
        for (const p of [...people, 'boss', 'chief']) for (const k of ['proof', 'key']) fetch(`${db}/hospital/${k}/${room}/${p}.json`, { method: 'DELETE' }).catch(() => {});
      },
    };
  }
  // QUIET_MS: Firebase는 30초쯤마다 살아 있다는 신호를 보낸다. 이만큼 조용하면 끊긴 것으로 본다
  const api = { merge, apply, toRoom, CODE, QUIET_MS: 45000 };
  if (typeof module !== 'undefined') module.exports = api; else { root.liveStore = liveStore; root.LIVE = api; }
})(globalThis);
