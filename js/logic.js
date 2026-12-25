// 병원길라잡이 계산 규칙. 화면·저장소와 떨어져 있어 node로 시험한다(tests/logic.test.js).
(function (root) {
  // 조정할 수 있는 값
  const C = {
    MOVE_KM: 1,               // 이만큼 움직이면 목록·원을 다시 계산
    LIST_MS: 120000,          // 또는 이 시간이 지나면
    ROUTE_MS: 180000,         // 이동 중 소요시간 새로 고침 간격
    ROUTE_STILL_MS: 600000,   // 멈춰 있을 때 간격(교통 상황 반영)
    AUTO_N: 10, MORE_N: 10,   // 자동 / 버튼 한 번에 계산할 병원 수
    RINGS: [10, 20, 30, 40, 50],   // 처음부터 켜 두는 반경
    FAR: [100, 150, 200, 1000],    // 필요할 때 켜는 반경. 1000 = 전국
    NEW_MS: 300000,           // '새로 들어옴' 표시 시간
    TAKE_MS: 30000,           // 시간을 물으러 간 창이 답이 없으면 다른 창이 다시 묻기까지
    FAIL_MS: 300000,          // 시간을 못 받은 병원을 다시 묻기까지(이동해서 새로 잴 때는 함께 다시 묻는다)
    CHAT_MS: 6 * 3600000,     // 채팅 자동 삭제
  };
  const MAX = C.RINGS[C.RINGS.length - 1];
  const rad = d => d * Math.PI / 180;
  function distKm(a, b) {
    const s = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(s));
  }
  // 법인·재단 이름을 뺀다. 붙여 쓴 이름도 마지막 재단·학원 뒤만 남긴다. 병원 이름이 안 남으면 그대로 둔다.
  // 근로복지공단은 빼면 '대전병원'처럼 어디인지 모르게 되어 남긴다.
  function shortName(full) {
    let s = full.replace(/\((재|의|학|사|복)\)|㈜/g, ' ').replace(/\([^)]*(법인|재단)[^)]*\)\s*$/, '').trim();
    s = s.replace(/^의\)/, '').replace(/^(의료|재단|학교|사회복지)법인\)?\s*(?=\S)/, '').trim();
    const cut = s.replace(/^.*(재단|(?<!의)학원|(?<!근로복지)공단)\s*(?=.+(병원|의료원|의원|센터))/, '').trim();
    return (cut.length >= 3 ? cut : s).replace(/^근로복지공단\s*/, '근로복지공단 ') || full;
  }
  const newRoom = ({ id, sido, amb, owner, unit = '', dept = '', now }) => ({
    id, sido, unit, dept, owner, made: now, amb: { ...amb }, calc: null, routeAt: null, routes: {}, km: {}, ask: {}, fail: {}, wipe: false, calls: 0,
    seen: {}, newAt: {}, call: {}, log: [], people: {}, assign: {}, assignLog: [], steps: [], chat: [], skew: 0,
  });
  const st = (r, id) => r.call[id]?.st ?? '';
  // V = 화면에서 켜 둔 것 {lv: 등급들(null이면 전부), km: 반경들}. 등급을 모르는 병원은 늘 보여 준다
  const ALL = { lv: null, km: C.RINGS }, reach = V => Math.max(...V.km), on = (V, h) => !V.lv || !h.lv || V.lv.includes(h.lv);
  const inside = (r, H, km = MAX, V = ALL) => H.map(h => ({ h, d: distKm(r.calc, h) })).filter(x => x.d <= km && on(V, x.h)).sort((a, b) => a.d - b.d);
  // 육지와 다리로 이어지지 않은 곳. 서로 다르면 차로 갈 수 없으니 길찾기를 묻지 않는다
  const island = p => p.lat < 33.7 ? '제주' : p.lon > 130.6 ? '울릉' : p.lon < 124.9 && p.lat > 37 ? '백령' : '';
  const noRoad = (r, h) => island(r.calc) !== island(h);
  const fits = (r, h) => !!r.dept && h.depts.includes(r.dept);
  // 시간을 물어볼 순서: 50km 안은 가까운 순, 그 밖은 과목 등록 → 등급 → 가까운 순
  const rank = (r, x) => x.d <= MAX ? [0, 0, 0, x.d] : [1, r.dept && !fits(r, x.h) ? 1 : 0, x.h.lv || 9, x.d];
  const cmp = (p, q) => { for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return p[i] - q[i]; return 0; };

  // route(from, hospital) → 분이 있으면(가짜 시간) 바로 적는다. 없으면 물어볼 병원을 r.ask에 올려 두고,
  // 창 하나가 take로 맡아 중계 서버에 물은 뒤 answer로 적는다. 결과는 방에 있는 모두가 함께 본다.
  function ask(r, h, route) { if (route) { r.routes[h.id] = route(r.calc, h); r.calls++; } else { delete r.fail[h.id]; r.ask[h.id] = { at: 0 }; } }
  const ready = (r, real) => Object.keys(r.ask).filter(id => real - r.ask[id].at >= C.TAKE_MS);
  function take(r, real) {
    const ids = ready(r, real).slice(0, 20); for (const id of ids) r.ask[id].at = real;
    r.calls += ids.length;
    return ids.length ? { ids, from: { lat: r.calc.lat, lon: r.calc.lon }, round: r.routeAt.at, at: real } : null;
  }
  function answer(r, job, min, now, km = {}) {               // min: {병원: 분 또는 null}. 통째로 실패하면 {}
    if (r.routeAt.at !== job.round) return false;   // 그사이 새로 묻기 시작했으면 옛 답은 버린다
    if (r.wipe) { r.routes = {}; r.km = {}; r.wipe = false; }
    r.km ??= {};  // 옛 자리에서 잰 시간은 새 답이 온 순간에 지운다(목록이 깜빡이지 않게)
    for (const id of job.ids) { if (r.ask[id]?.at !== job.at) continue; delete r.ask[id]; delete r.km[id]; if (km[id] != null) r.km[id] = km[id]; if (min[id] == null) { delete r.routes[id]; r.fail[id] = now; } else r.routes[id] = min[id]; }
    return true;
  }
  function update(r, H, now, route, V = ALL) {
    const first = !r.calc;
    if (first || distKm(r.amb, r.calc) >= C.MOVE_KM || now - r.calc.at >= C.LIST_MS) {
      r.calc = { ...r.amb, at: now };
      for (const { h } of inside(r, H)) if (!r.seen[h.id]) { r.seen[h.id] = 1; if (!first) r.newAt[h.id] = now; }
    }
    const near = inside(r, H, reach(V), V).filter(x => st(r, x.h.id) !== 'no' && !noRoad(r, x.h)).sort((a, b) => cmp(rank(r, a), rank(r, b))).slice(0, C.AUTO_N).map(x => x.h);
    const want = new Set([...near, ...H.filter(h => ['calling', 'yes'].includes(st(r, h.id)) && !noRoad(r, h))]);
    const age = r.routeAt ? now - r.routeAt.at : Infinity, moved = !!r.routeAt && distKm(r.calc, r.routeAt) >= C.MOVE_KM;
    const due = !r.routeAt || (moved ? age >= C.ROUTE_MS : age >= C.ROUTE_STILL_MS);
    if (due) {
      if (moved && route) r.routes = {};            // 옛 자리에서 잰 시간은 남기지 않는다
      if (moved && !route) r.wipe = true;
      r.ask = {}; r.fail = {};
      r.routeAt = { ...r.calc, at: now };
    }
    for (const h of want) if (due || (r.routes[h.id] === undefined && !r.ask[h.id] && now - (r.fail[h.id] ?? -Infinity) >= C.FAIL_MS)) ask(r, h, route);
  }
  // '다음 10곳 시간 보기': 지금 이 사람 목록에 보이는 순서대로
  const nextIds = (r, H, me, order, now, V) => rows(r, H, me, now, order, V).filter(x => !x.out && !x.noRoad && x.min === undefined && x.st !== 'no' && !x.wait && now - (r.fail[x.id] ?? -Infinity) >= C.FAIL_MS).slice(0, C.MORE_N).map(x => x.id);
  function moreRoutes(r, H, me, route, order, now = 0, V = ALL) {
    const ids = nextIds(r, H, me, order, now, V);
    for (const id of ids) ask(r, H.find(h => h.id === id), route);
    return ids.length;
  }

  function rings(r, H, V = ALL) {
    return [...V.km].sort((a, b) => a - b).map(km => {
      const v = inside(r, H, km, V), no = v.filter(x => st(r, x.h.id) === 'no').length;
      return { km, n: v.length, no, state: !v.length ? 'empty' : no === v.length ? 'full' : 'open' };
    });
  }
  // 켜 둔 반경이 모두 불가이거나 병원이 없으면 다음 반경을 켠다. 직접 끈 반경(off)은 다시 켜지 않는다
  function grow(r, H, V, off = []) {
    const km = [...V.km], added = [];
    for (;;) {
      const top = Math.max(...km), next = [...C.RINGS, ...C.FAR].find(k => k > top);
      if (!next || off.includes(next) || rings(r, H, { ...V, km: [top] })[0].state === 'open') return added;
      km.push(next); added.push(next);
    }
  }
  // 전화를 나눠 맡는 여섯 권역(사용자가 정함). 저장할 때는 순서대로 01~06
  const AREAS = { 수도권: ['서울', '경기', '인천'], 중부권: ['강원', '충북', '충남', '대전', '세종'], 경상북부: ['대구', '경북'], 경상남부: ['부산', '울산', '경남'], 전라권: ['광주', '전북', '전남'], 제주권: ['제주'] };
  const areaOf = sido => Object.keys(AREAS).find(a => AREAS[a].includes(sido)) ?? sido;
  const myAreas = (r, me) => Object.keys(r.assign).filter(a => r.assign[a][me.pid]);

  // 이름으로 찾기: 등급·반경과 상관없이 전국에서, 적은 낱말이 모두 들어간 병원을 가까운 순으로. list = 지금 목록(번호를 그대로 쓴다)
  const FIND_N = 20, flat = s => String(s ?? '').toLowerCase().replace(/\s+/g, '');
  function search(r, H, me, now, q, list, V = ALL) {
    const words = String(q ?? '').trim().split(/\s+/).filter(Boolean).map(flat); if (!words.length) return { found: [], n: 0 };
    const hit = new Set(H.filter(h => { const t = [h.sido, h.name, h.full].map(flat).join('|'); return words.every(w => t.includes(w)); }).map(h => h.id)), have = new Map(list.map(x => [x.id, x]));
    const all = rows(r, H.filter(h => hit.has(h.id)), me, now, [], { lv: null, km: [1000] }).sort((a, b) => a.d - b.d).map(x => ({ ...(have.get(x.id) ?? { ...x, no: undefined, out: x.d > reach(V), off: !on(V, x) }), hit: true }));
    return { found: all.slice(0, FIND_N), n: all.length };
  }
  function rows(r, H, me, now, order, V = ALL) {
    const mine = myAreas(r, me);
    const all = H.map(h => ({
      ...h, d: distKm(r.calc, h), min: r.routes[h.id], km: r.km?.[h.id], wait: !!r.ask[h.id], failed: !!r.fail[h.id], st: st(r, h.id), call: r.call[h.id],
      mine: mine.includes(areaOf(h.sido)), dim: mine.length > 0 && !mine.includes(areaOf(h.sido)),
      ...(r.call[h.id]?.st === 'no' ? { soon: SOON.test(lastLog(r, h.id)?.why ?? ''), tries: r.log.filter(l => l.hid === h.id && l.result === 'no' && !l.reopened).length } : {}),
      fit: fits(r, h), noRoad: noRoad(r, h), isNew: now - (r.newAt[h.id] ?? -Infinity) < C.NEW_MS,
    })).map(x => ({ ...x, out: x.d > reach(V) })).filter(x => x.st || (!x.out && on(V, x)));   // 이미 전화한 병원은 버튼을 꺼도 남긴다(중복 전화 방지)
    all.filter(x => !x.out && x.min !== undefined && x.st !== 'no').sort((a, b) => a.min - b.min).forEach((x, i) => { x.no = i + 1; });
    const key = x => { const none = x.min === undefined, far = none && x.d > MAX; return [x.out, x.st === 'no', x.st === 'no' && !x.soon, !x.mine, none, none && x.noRoad, far, !x.fit, far ? x.lv || 9 : 0, x.min ?? x.d].map(Number); };
    all.sort((a, b) => cmp(key(a), key(b)));
    // 전화 중인 병원은 이 화면에서 있던 자리에 붙들어 둔다
    const held = all.filter(x => x.st === 'calling' && order.includes(x.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const out = all.filter(x => !held.includes(x));
    for (const x of held) out.splice(Math.min(order.indexOf(x.id), out.length), 0, x);
    return out;
  }

  const who = p => `${p.org} ${p.name}`;
  const openLog = (r, id) => [...r.log].reverse().find(l => l.hid === id);
  function claim(r, id, me, now, again) {
    if (again ? r.call[id]?.st !== 'no' : r.call[id]) return false;   // 먼저 찍은 곳이 맡는다. again = 수용 불가인 곳에 다시 전화
    r.call[id] = { st: 'calling', pid: me.pid, by: who(me), at: now };
    r.log.push({ hid: id, org: me.org, name: me.name, pressed: now });
    return true;
  }
  const mayTouch = (c, me) => !!c && (c.pid === me.pid || !!me.admin);
  function result(r, id, res, me, now) {
    const c = r.call[id];
    if (c?.st !== 'calling' || !mayTouch(c, me) || !['no', 'yes'].includes(res)) return false;
    c.st = res; c.at = now;
    Object.assign(openLog(r, id), { ended: now, result: res, resultBy: who(me) });
    return true;
  }
  // 수용 불가 이유. 번호로 남기고, 기타(z)만 짧은 메모를 붙일 수 있다. 번호의 뜻은 바꾸지 말 것
  const WHY = { 1: '응급실 자리 없음', 2: '중환자실 자리 없음', 3: '입원실 자리 없음', 4: '해당 과 의사 없음', 5: '해당 과 의사 수술 중', 6: '다른 중환자 처치 중', 7: '전화 안 받음', 8: '격리실 자리 없음', 9: '수술·시술 불가', a: '장비 고장', z: '기타' };
  const whyText = l => l?.result === 'no' && l.why ? [...l.why].map(c => WHY[c] && (c === 'z' && l.memo || WHY[c])).filter(Boolean).join(', ') : '';
  const SOON = /[567]/;                             // 조금 뒤에는 받아 줄 수 있는 이유: 의사 수술 중, 다른 중환자 처치 중, 전화 안 받음
  const lastLog = (r, id) => { const l = openLog(r, id); return l && !l.reopened ? l : undefined; };
  function why(r, id, codes, memo, me) {
    const l = lastLog(r, id); if (r.call[id]?.st !== 'no' || !l || !mayTouch(r.call[id], me) || !/^[1-9a-z]{1,20}$/.test(codes)) return false;
    l.why = codes; l.memo = codes.includes('z') ? memo : ''; return true;
  }
  function reopen(r, id, me, now) {                 // 잘못 눌렀을 때. 기록은 남긴다
    if (!mayTouch(r.call[id], me)) return false;
    delete r.call[id]; Object.assign(openLog(r, id), { reopened: now, reopenedBy: who(me) });
    return true;
  }
  function assign(r, area, pid, on, me, now) {
    if (!canAssign(r, me) || !r.people[pid] || !AREAS[area] || !!r.assign[area]?.[pid] === on) return false;
    r.assign[area] ??= {};
    if (on) r.assign[area][pid] = true; else delete r.assign[area][pid];
    r.assignLog.push({ at: now, by: who(me), area, to: who(r.people[pid]), on });
    return true;
  }
  // 처리 단계: 구급대 요청(방 만들기) → 시도 구급상황관리센터 처리 → 중앙 구급상황관리센터 지원 요청 → 중앙 구급상황관리센터 합류. 기록을 덧붙이고 지금 단계는 기록에서 읽는다
  const STEP = { take: '시도 구급상황관리센터 처리 시작', help: '중앙 구급상황관리센터 지원 요청', cancel: '중앙 구급상황관리센터 지원 요청 취소', join: '중앙 구급상황관리센터 합류', ncall: '중앙응급의료상황실 지원 요청', ncancel: '중앙응급의료상황실 지원 요청 취소', njoin: '중앙응급의료상황실 합류' };
  function stage(r) {
    let take, help, join, ncall, njoin;                // n = 중앙응급의료상황실. 시도 구급상황관리센터가 요청하고, 큰 단계(now)와는 따로 간다
    for (const s of r.steps ?? []) if (s.act === 'ncall') ncall ??= s; else if (s.act === 'ncancel') { if (!njoin) ncall = undefined; } else if (s.act === 'njoin') njoin ??= s; else if (s.act === 'take') take ??= s; else if (s.act === 'help') help ??= s; else if (s.act === 'cancel') { if (!join) help = undefined; } else join ??= s;
    return { take, help, join, ncall, njoin, now: join ? 'join' : help ? 'help' : take ? 'take' : 'new' };
  }
  function canMark(r, act, me) {
    const s = stage(r);
    if (act === 'njoin') return me.role === 'nemc' && !s.njoin;
    return act === 'join' ? me.role === 'chief' && !s.join : me.role === 'deputy' && me.sido === r.sido && (act === 'take' ? !s.take : act === 'help' ? !s.help && !s.join : act === 'cancel' ? !!s.help && !s.join : act === 'ncall' ? !s.ncall && !s.njoin : act === 'ncancel' && !!s.ncall && !s.njoin);
  }
  // 담당 지정은 한 번에 한쪽만: 처음에는 그 시도의 시도 구급상황관리센터, 중앙 구급상황관리센터가 합류한 뒤에는 중앙 구급상황관리센터
  const canAssign = (r, me) => stage(r).join ? me.role === 'chief' : me.role === 'deputy' && me.sido === r.sido;
  // '우리가 처리'를 누른 시도 구급상황관리센터가 자동으로 맡을 자기 권역. 이미 누가 맡았으면 건드리지 않는다
  const autoArea = (r, act) => { const a = areaOf(r.sido); return act === 'take' && !stage(r).join && AREAS[a] && !Object.keys(r.assign[a] ?? {}).length ? a : ''; };
  function mark(r, act, me, now) {
    if (!canMark(r, act, me)) return false; const area = autoArea(r, act);
    (r.steps ??= []).push({ at: now, by: who(me), act });
    if (area && r.people[me.pid]) { r.assign[area] = { [me.pid]: true }; r.assignLog.push({ at: now, by: who(me), area, to: who(me), on: true }); }
    return true;
  }
  // 방 목록 순서: 시도 구급상황관리센터는 새 요청부터, 중앙 구급상황관리센터는 지원 요청부터(오래 기다린 순), 나머지는 최근 순
  function queue(list, me) {
    const first = { deputy: 'new', chief: 'help' }[me.role], n = me.role === 'nemc', top = r => (n ? !stage(r).njoin : stage(r).now === first) ? 0 : 1, since = r => ((n ? stage(r).ncall : stage(r).help) ?? { at: r.made }).at;
    return [...list].sort((a, b) => top(a) - top(b) || (top(a) ? b.made - a.made : since(a) - since(b)));
  }
  // 불가를 받은 뒤 이어서 전화할 곳: 화면 순서에서 아직 아무도 전화하지 않은 첫 병원
  // 등록 화면에 적은 것을 확인해 사람 자료로 만든다. 틀리면 까닭을 글로 돌려준다. 길이는 Firebase 규칙과 같다(소속 30자, 이름 20자)
  const START = { 서울: [37.567, 126.978], 부산: [35.18, 129.075], 대구: [35.871, 128.601], 인천: [37.456, 126.705], 광주: [35.16, 126.853], 대전: [36.35, 127.385], 울산: [35.538, 129.311], 세종: [36.48, 127.289], 경기: [37.264, 127.029], 강원: [37.881, 127.73], 충북: [36.815, 127.79], 충남: [36.815, 127.114], 전북: [35.82, 127.109], 전남: [34.816, 126.463], 경북: [36.576, 128.506], 경남: [35.238, 128.692], 제주: [33.5, 126.531] };   // GPS를 붙이기 전까지 쓰는 시험용 시작 위치
  function person({ role, sido, unit, name }) {
    const tidy = s => String(s ?? '').replace(/\s+/g, ' ').trim(); unit = tidy(unit); name = tidy(name);
    if (!['amb', 'deputy', 'chief', 'nemc'].includes(role)) return '역할을 골라 주세요.';
    if (role === 'nemc') unit = '중앙응급의료상황실'; if (role === 'chief') unit = '중앙 구급상황관리센터'; if (role === 'chief' || role === 'nemc') sido = '전국'; else if (!START[sido]) return '시도를 골라 주세요.';
    if (unit === sido || unit.startsWith(sido + ' ')) unit = unit.slice(sido.length + 1);
    if (role !== 'deputy' && !unit) return '소속을 적어 주세요.'; if (!name) return '이름을 적어 주세요.';
    if (unit.length > 20) return '소속은 20자까지 적을 수 있습니다.'; if (name.length > 20) return '이름은 20자까지 적을 수 있습니다.';
    return { role, sido, org: role === 'chief' || role === 'nemc' ? unit : `${sido} ${role === 'deputy' ? '구급상황관리센터' : unit}`, name, ...(role === 'amb' ? { at: { lat: START[sido][0], lon: START[sido][1] } } : role === 'nemc' ? {} : { admin: true }) };
  }
  // 새로 잡힌 위치를 어떻게 할지: out 한국 밖, rough 너무 부정확, move 100m 넘게 움직임, still 제자리
  function fix(last, p) {
    if (!(p.lat >= 33 && p.lat <= 39 && p.lon >= 124 && p.lon <= 132)) return 'out';
    if (last && p.acc > 1000 && p.acc > (last.acc ?? 0)) return 'rough';
    return !last || distKm(last, p) >= .1 ? 'move' : 'still';
  }
  const GPS_OLD_MS = 180000;                        // 이만큼 새 위치가 없으면 멈춘 것으로 알린다
  const nextCall = (list, skip) => list.find(x => !x.st && !x.out && !x.noRoad && x.id !== skip);
  // 추천할 병원 {x, again}. 50km 안(또는 내 담당)의 새 병원 → 곧 받아 줄 수 있는 곳에 한 번 다시 → 더 먼 새 병원 → 새 병원이 없으면 모두 다시(덜 건 곳, 곧 받아 줄 수 있는 곳, 가까운 순)
  function recommend(list, skip) {
    const x = nextCall(list, skip); if (x && (x.mine || x.d <= MAX)) return { x, again: false };
    const key = y => [y.tries, !y.soon, !y.mine, y.min ?? y.d].map(Number), y = list.filter(y => y.st === 'no' && !y.out && !y.noRoad && y.id !== skip).sort((a, b) => cmp(key(a), key(b)))[0];
    return y && (!x || (y.soon && y.tries === 1)) ? { x: y, again: true } : { x, again: false };
  }
  function coverage(r, H, V = ALL) {
    const count = {};
    for (const { h } of inside(r, H, reach(V), V)) { const a = areaOf(h.sido); count[a] = (count[a] ?? 0) + 1; }
    for (const s in r.assign) if (Object.keys(r.assign[s]).length) count[s] ??= 0;
    const at = a => { const i = Object.keys(AREAS).indexOf(a); return i < 0 ? 99 : i; };
    return Object.keys(count).sort((a, b) => at(a) - at(b)).map(area => {
      const pids = Object.keys(r.assign[area] ?? {});
      return { area, n: count[area], pids, state: !pids.length ? 'none' : pids.length > 1 ? 'many' : 'one' };
    });
  }
  const canSee = (r, me, joined = []) => me.role === 'chief' || (me.role === 'deputy' && me.sido === r.sido) || (me.role === 'nemc' && !!(stage(r).ncall || stage(r).njoin)) || (me.role === 'amb' && (r.owner === me.pid || joined.includes(r.id)));
  const unread = (r, readAt, now) => r.chat.filter(c => c.at > readAt && now - c.at < C.CHAT_MS).length;   // 내가 쓴 글은 채팅 탭이 열린 채라 읽은 것으로 남는다
  function expire(r, now) { r.chat = r.chat.filter(c => now - c.at < C.CHAT_MS); }

  function move(p, deg) { const a = deg * Math.PI / 180; p.lat += Math.cos(a) / 111.195; p.lon += Math.sin(a) / 111.195 / Math.cos(p.lat * Math.PI / 180); }   // 1km (시연)

  const LEVEL = ['', '권역센터', '지역센터', '지역기관', '신고기관'];   // 응급의료기관 등급(짧은 이름)
  const RES = { no: '수용 불가', yes: '수용 가능' };
  function csv(r, H) {
    const t = ms => ms ? new Date(ms).toLocaleString('sv-SE') : '';
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const lines = [['병원', '시도', '전화 버튼 누른 시각', '결과 찍은 시각', '결과', '수용 불가 이유', '전화한 소속', '전화한 사람', '결과 찍은 사람', '고친 시각', '고친 사람']];
    for (const l of r.log) { const h = H.find(x => x.id === l.hid); lines.push([h?.name, h?.sido, t(l.pressed), t(l.ended), RES[l.result] ?? '결과 없음', whyText(l), l.org, l.name, l.resultBy, t(l.reopened), l.reopenedBy]); }
    if (r.steps?.length) { lines.push([], ['처리 단계', '시각', '누른 사람'], ['병원 선정 요청', t(r.made), r.unit]); for (const s of r.steps) lines.push([STEP[s.act], t(s.at), s.by]); }
    lines.push(['버튼을 누른 기록이며 실제 통화 여부의 증명이 아닙니다.']);
    return '\ufeff' + lines.map(a => a.map(cell).join(',')).join('\r\n');
  }
  const api = { C, fix, GPS_OLD_MS, SIDOS: Object.keys(START), person, nextCall, recommend, AREAS, areaOf, distKm, shortName, newRoom, update, nextIds, move, ready, take, answer, moreRoutes, rings, grow, rows, claim, result, reopen, WHY, whyText, lastLog, why, mayTouch, assign, coverage, canSee, unread, expire, STEP, stage, canMark, canAssign, autoArea, mark, queue, csv, RES, LEVEL, search, ask };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(globalThis);
