// 구급대 휴대폰의 실제 위치. 방을 만든 기기만, 그 방을 열어 둔 동안에만 쓴다. 화면이 꺼지면 휴대폰이 멈출 수 있다.
globalThis.makeGps = ({ place, draw }) => {
  const HIGH = { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }, BEAT_MS = 60000, GAP_MS = 5000;
  const read = p => ({ lat: Math.round(p.coords.latitude * 1e5) / 1e5, lon: Math.round(p.coords.longitude * 1e5) / 1e5, acc: Math.min(100000, Math.round(p.coords.accuracy)) });
  const why = e => e?.code === 1 ? '위치 사용이 막혀 있습니다. 휴대폰과 브라우저의 위치 권한을 켜 주세요.' : e?.code === 3 ? '위치를 찾는 데 너무 오래 걸립니다.' : '위치를 받지 못했습니다.';
  let watch = null, beat = null, last = null, sent = 0, busy = false, error = '';
  const say = s => { if (error !== s) { error = s; draw(); } };
  const once = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok(read(p)), e => no(new Error(why(e))), { ...HIGH, maximumAge: 0 }) : no(new Error('이 기기에서는 위치를 받을 수 없습니다.')));
  async function take(p, force) {
    const kind = L.fix(last, p); if (kind === 'out') return say('한국 밖 위치가 잡혀 쓰지 않았습니다.'); if (kind === 'rough') return say('위치가 많이 빗나가 앞의 위치를 그대로 씁니다.');
    say(''); if (busy || !(force || (kind === 'move' && Date.now() - sent >= GAP_MS))) return;
    busy = true; const mine = watch; try { if (await place(p) && mine === watch) { last = p; sent = Date.now(); } } finally { busy = false; }
  }
  const now = () => { if (watch === null) return; const mine = watch; once().then(p => { if (mine === watch) take(p, true); }, e => { if (mine === watch) say(e.message); }); };
  return {
    once, now, get error() { return error; },
    start(from) { this.stop(); last = from; if (!navigator.geolocation) return say('이 기기에서는 위치를 받을 수 없습니다.'); watch = navigator.geolocation.watchPosition(p => take(read(p)), e => say(why(e)), HIGH); beat = setInterval(now, BEAT_MS); now(); },   // 1분마다 멈춰 있어도 보내 살아 있음을 알린다
    stop() { if (watch !== null) navigator.geolocation.clearWatch(watch); clearInterval(beat); watch = beat = last = null; error = ''; },
  };
};
