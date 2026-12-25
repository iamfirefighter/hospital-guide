// 저장소 1: 이 브라우저(localStorage) 안에서만. 같은 브라우저의 다른 창과 공유된다.
globalThis.localStore = ({ H, route, KEY, who, draw, toast, view }) => {
  const live = !route;
  let roomId = '', joined = JSON.parse(sessionStorage.getItem('joined') ?? '[]');
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? { rooms: {} }; } catch { return { rooms: {} }; } };
  async function change(fn) {                       // 읽고-고치고-쓰기를 창끼리 겹치지 않게
    const run = () => { const db = load(), r = fn(db); localStorage.setItem(KEY, JSON.stringify(db)); return r; };
    let out; try { out = await navigator.locks.request(KEY, run); } catch (e) { if (e.name !== 'SecurityError') throw e; out = run(); }
    draw(); return out;
  }
  const see = r => r && L.canSee(r, who(), joined) ? r : null, get = id => see(load().rooms[id]);
  const clock = r => Date.now() + r.skew;           // 이동 시연 때 앞당긴 시각(목록·길찾기 갱신에만 쓴다)
  const inRoom = async fn => { const out = await change(db => { const r = see(db.rooms[roomId]); if (!r) return; const out = fn(r); L.update(r, H, clock(r), route, view()); return out; }); pump(); return out; };
  // 물어볼 병원이 있으면 이 창이 맡아 중계 서버에 묻고 방에 적는다
  async function pump() {
    const id = roomId, r = load().rooms[id]; if (!live || !r?.calc || !L.ready(r, Date.now()).length) return;
    const job = await change(db => db.rooms[id] && L.take(db.rooms[id], Date.now())); if (!job) return;
    const got = await askRoutes(job.from, job.ids, toast);
    await change(db => { const r = db.rooms[id]; if (r) L.answer(r, job, got.min, clock(r), got.km); });
    pump();
  }
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) draw(); });
  // 멈춰 있어도 2분 규칙과 채팅 삭제가 돌아가게 한다. 위치 계산은 방을 만든 구급대 창만 한다.
  setInterval(() => {
    const db = load(), old = Object.values(db.rooms).some(r => r.chat.some(c => Date.now() - c.at >= L.C.CHAT_MS));
    if (old) change(db => Object.values(db.rooms).forEach(r => L.expire(r, Date.now())));
    if (db.rooms[roomId]?.owner === who().pid) inRoom(() => {});
  }, 15000);
  const acts = {
    claim: (r, me, id, again) => L.claim(r, id, me, Date.now(), again), result: (r, me, id, res) => L.result(r, id, res, me, Date.now()), reopen: (r, me, id) => L.reopen(r, id, me, Date.now()),
    why: (r, me, id, codes, memo) => L.why(r, id, codes, memo, me),
    assign: (r, me, area, pid, on) => L.assign(r, area, pid, on, me, Date.now()), chat: (r, me, text) => r.chat.push({ at: Date.now(), pid: me.pid, by: `${me.org} ${me.name}`, text }),
    pt: (r, me, b) => { r.pt ??= {}; for (const k in b) r.pt[k] = { v: b[k], at: Date.now(), pid: me.pid, by: `${me.org} ${me.name}` }; return true; }, vital: (r, me, x) => (r.vital ??= []).push({ ...x, id: newId(8), at: Date.now(), pid: me.pid, by: `${me.org} ${me.name}` }), unvital: (r, me, i) => { r.vital = (r.vital ?? []).filter(x => x.id !== i || x.pid !== me.pid); return true; },
    mark: (r, me, act) => L.mark(r, act, me, Date.now()),
    more: (r, me, order) => L.moreRoutes(r, H, me, route, order, clock(r), view()), time: (r, me, id) => { L.ask(r, H.find(h => h.id === id), route); return true; }, place: (r, me, p) => { r.amb = { lat: p.lat, lon: p.lon, acc: p.acc, at: Date.now() }; return true; }, step: (r, me, heading) => { L.move(r.amb, heading); r.skew += 60000; },
  };
  return {
    self: who, get, clock, offline: () => false, chatNote: '방을 닫으면 지워지고, 6시간이 지나도 지워집니다.',
    list: () => Object.values(load().rooms).filter(see),
    async create({ dept, at }) { const me = who(), id = newId(18); await change(db => { db.rooms[id] = L.newRoom({ id, sido: me.sido, unit: me.org, dept, amb: at, owner: me.pid, now: Date.now() }); }); return id; },
    invited(id) { if (who().role === 'amb' && !joined.includes(id)) { joined.push(id); sessionStorage.setItem('joined', JSON.stringify(joined)); } },
    async enter(id) { if (!load().rooms[id]) return '없거나 닫힌 방입니다.'; if (!get(id)) return '이 방을 볼 수 없습니다.'; roomId = id; const me = who(); await inRoom(r => { r.people[me.pid] = { pid: me.pid, org: me.org, name: me.name }; }); return ''; },
    wake() {}, poke: () => roomId && inRoom(() => {}), leave() { roomId = ''; }, reset() { joined = []; sessionStorage.removeItem('joined'); },
    act: (name, ...a) => inRoom(r => acts[name](r, who(), ...a)),
    close: id => change(db => { const r = see(db.rooms[id]); if (r && (who().admin || r.owner === who().pid)) delete db.rooms[id]; }),
  };
};
globalThis.newId = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
// 중계 서버에 소요시간을 묻는다. 통째로 실패하면 빈 답. km는 도로 거리
globalThis.askRoutes = async (from, to, toast) => {
  try {
    const res = await fetch(askRoutes.url ?? '/route', { method: 'POST', headers: { 'content-type': 'application/json', ...askRoutes.auth?.() }, body: JSON.stringify({ from, to, ...(askRoutes.at ? { at: to.map(askRoutes.at) } : {}) }), signal: AbortSignal.timeout(30000) }), b = await res.json();
    if (res.status === 401) askRoutes.denied?.(); if (res.ok) return { min: b.min, km: b.km ?? {} }; toast(`소요시간을 받지 못했습니다: ${b.error}`);
  } catch { toast('소요시간을 받지 못했습니다: 중계 프로그램이 답하지 않습니다.'); }
  return { min: {}, km: {} };
};
