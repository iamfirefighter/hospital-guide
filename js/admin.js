// 앱 관리자 창: 전국의 열린 방을 보고 삭제한다. 비밀번호와 표는 이 창에만 두고 저장하지 않으므로, 창을 닫으면 다시 묻는다
globalThis.makeAdmin = ({ el, api, db, dialog: d, ago, day }) => {
  const PLACE = '앱관리자 전국', WORD = '모두삭제', BATCH = 5;
  let token = '', rooms = [], sure = '', busy = false, timer = 0, note = null, turn = 0;
  const post = async (path, body) => { try { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }), b = await r.json(); return { ...b, ok: r.ok, status: r.status }; } catch { return { error: '서버에 연결하지 못했습니다. 잠시 뒤 다시 하세요.' }; } };
  const top = () => el('div.line', {}, el('h2.grow', {}, '앱 관리자'), el('button', { onclick: () => d.close() }, '닫기'));
  const say = t => { if (note) note.textContent = t; };
  function login(why = '') {
    token = ''; clearInterval(timer); const code = el('input', { type: 'password', autocomplete: 'off', maxlength: 59, placeholder: '앱 관리자 비밀번호', 'aria-label': '앱 관리자 비밀번호' }), msg = el('p.s-no', { role: 'alert' }, why), mine = turn;
    d.replaceChildren(top(), el('p.sub', {}, '전국의 환자 방을 삭제할 수 있는 곳입니다. 창을 닫으면 비밀번호를 다시 묻습니다.'), el('form.line', { onsubmit: async e => {
      e.preventDefault(); msg.textContent = ''; if (!code.value.trim()) { msg.textContent = '비밀번호를 넣어 주세요.'; return; } const b = await post('/login', { place: PLACE, code: code.value }); if (mine !== turn || !d.open) return;
      if (!b.token) { msg.textContent = b.error; code.select(); return; } token = b.token; sure = ''; rooms = []; note = el('p', { role: 'status' }, '받는 중…'); draw(); load(); timer = setInterval(() => { if (!busy && !sure && !document.hidden && !d.querySelector('#wipe-word')?.value) load(); }, 30000);
    } }, code, el('button.go', {}, '확인')), msg); code.focus();
  }
  async function load() {
    const mine = turn, g = await post('/admin', { do: 'list' }); if (mine !== turn) return; if (g.status === 401) return login('비밀번호를 다시 넣어 주세요.'); if (!g.rooms) return say(g.error);
    const got = await Promise.all(g.rooms.map(async id => { try { const r = await fetch(`${db}/hospital/rooms/${id}.json`, { cache: 'no-store', signal: AbortSignal.timeout(15000) }), s = r.ok ? await r.json() : null; return r.ok && !s?.made ? null : { id, r: s && LIVE.toRoom(id, s) }; } catch { return { id, r: null }; } }));
    if (mine !== turn || busy) return; rooms = got.filter(Boolean).sort((a, b) => (b.r?.made ?? 0) - (a.r?.made ?? 0)); if (note.textContent === '받는 중…') say(''); draw();
  }
  async function remove(ids) {
    busy = true; sure = ''; const mine = turn; let done = 0, fail = 0, why = ''; draw();
    for (let i = 0; i < ids.length; i += BATCH) {
      say(`삭제하는 중… ${done}/${ids.length}`); const part = ids.slice(i, i + BATCH), g = await post('/admin', { do: 'delete', rooms: part }); if (mine !== turn) { busy = false; return; }
      if (g.status === 401) { busy = false; return login('비밀번호를 다시 넣어 주세요.'); } const gone = g.done ?? []; done += gone.length; fail += part.length - gone.length; if (g.error) why = g.error; rooms = rooms.filter(x => !gone.includes(x.id));
    }
    busy = false; say(`방 ${done}곳을 삭제했습니다.${fail ? ` ${fail}곳은 삭제하지 못했습니다. ${why || '다시 해 주세요.'}` : ''}`); draw(); load();
  }
  const calling = x => x.r ? Object.values(x.r.call).filter(c => c.st === 'calling').length : 0;
  function item(x) {
    const n = calling(x), r = x.r;
    return el('li', { 'data-room': x.id }, el('div.grow', {}, el('b', {}, r ? r.unit : '정보를 읽지 못한 방'), n > 0 && el('span.live', {}, `전화 중 ${n}곳`), el('div.sub', {}, r ? `${day(r.made)} 개설 (${ago(r.made)}) · 참가자 ${Object.keys(r.people).length}명 · 전화 ${r.log.length}건` : '하루가 지났거나 연결이 안 된 방입니다.')),
      sure === x.id ? el('div.line', {}, el('button', { onclick: () => { sure = ''; draw(); } }, '취소'), el('button.no', { disabled: busy, onclick: () => remove([x.id]) }, '네, 삭제')) : el('button', { disabled: busy, onclick: () => { sure = x.id; draw(); } }, '삭제'));
  }
  function draw() {
    const was = d.querySelector('#wipe-word'), typed = busy ? '' : was?.value ?? '', on = was && document.activeElement === was;   // 목록이 새로 와도 적던 글자는 남긴다
    const live = rooms.filter(calling).length, word = el('input', { id: 'wipe-word', autocomplete: 'off', maxlength: 10, placeholder: WORD, 'aria-label': `모두 지우려면 ${WORD} 라고 적기`, oninput: () => ready() }), ready = () => { all.disabled = busy || word.value.replace(/\s/g, '') !== WORD; };
    const all = el('button.no', { disabled: true, onclick: () => remove(rooms.map(x => x.id)) }, `방 ${rooms.length}곳 모두 삭제`); word.value = typed; ready();
    d.replaceChildren(top(), el('p.s-no', {}, '삭제하면 환자 정보·채팅·사진·전화 기록·위치가 모두 사라지고 되돌릴 수 없습니다. 방에 있던 사람은 바로 나가집니다.'), note,
      el('div.line', {}, el('h2.grow', {}, `전국의 열린 방 ${rooms.length}곳`), el('button', { disabled: busy, onclick: () => { say('받는 중…'); load(); } }, '새로 고침')), rooms.length ? el('ul.wipes', {}, rooms.map(item)) : el('p.sub', {}, '열린 방이 없습니다.'),
      ...(rooms.length > 1 ? [el('div.wipeall', {}, el('b', {}, '모두 삭제'), el('p.sub', {}, `지금 보이는 방을 모두 지웁니다.${live ? ` 전화 중인 방이 ${live}곳 있습니다.` : ''} 지우려면 아래 칸에 '${WORD}'라고 적으세요.`), el('div.line', {}, word, all))] : [])); if (on && word.isConnected) word.focus();
  }
  d.addEventListener('close', () => { if (d.open) return; turn++; clearInterval(timer); token = ''; rooms = []; busy = false; note = null; d.replaceChildren(); });
  return () => { turn++; login(); d.showModal(); };
};
