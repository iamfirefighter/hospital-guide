// 구급환자 이송지연 보고(한글 파일). 방의 기록으로 채우고, 앱이 모르는 것은 파란 '수정필요'로 둔다. 모두 이 기기 안에서만 만든다
(function (root) {
  const L = typeof module !== 'undefined' ? require('./logic.js') : root.L;
  const FIX = '⟦수정필요⟧', TIME = '⟦00:00⟧', CENTER = '중앙구급상황관리센터', NEMC = '중앙응급의료상황실';   // ⟦ ⟧ 안은 파란 글자
  const two = n => String(n).padStart(2, '0'), hm = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
  const md = t => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()}.`; }, day = t => `’${String(new Date(t).getFullYear()).slice(2)}.${md(t)}(${'일월화수목금토'[new Date(t).getDay()]})`;
  const plain = s => String(s ?? '').replace(/[⟦⟧⏎]/g, '');

  // 비고에 적는 짧은 이름: 충남구상, 중앙구상, 중앙응급, 천안구급대
  const SHORT = { [CENTER]: '중앙구상', [NEMC]: '중앙응급' }, short = org => SHORT[org] ?? plain(org).replace(/^(\S+) 구급상황관리센터$/, '$1구상').replace(new RegExp(`^(${L.SIDOS.join('|')}) `), '');

  // 연락병원 칸은 한 줄에 일곱 글자가 들어간다. 긴 이름은 낱말이 끝나는 자리에서 줄을 바꾼다: 충청남도⏎홍성의료원
  const WIDE = 7, ODD = { 미리내천주성삼성직수도회천주성삼병원: '미리내|천주성삼|성직수도회|천주성삼병원', 금일마취통증의학과의원: '금일|마취통증|의학과의원', 메디필드한강병원: '메디필드|한강병원', 비에이치에스한서병원: '비에이치에스|한서병원', 비에스길종합병원: '비에스길|종합병원', 에이치플러스양지병원: '에이치플러스|양지병원', 에이치제이매그놀리아국제병원: '에이치제이|매그놀리아|국제병원', 에스엠지연세병원: '에스엠지|연세병원', 동두천중앙성모병원: '동두천|중앙성모병원', 베데스다복음병원: '베데스다|복음병원', 해남우리종합병원: '해남우리|종합병원', 완도군노화읍보건지소: '완도군|노화읍|보건지소', 울산광역시울주군울주병원: '울산광역시|울주군|울주병원', '일신기독교선교회 일신기독병원': '일신기독교|선교회 |일신기독병원', 연세대학교의과대학강남세브란스병원: '연세대학교|의과대학|강남세브란스|병원', 연세대학교의과대학용인세브란스병원: '연세대학교|의과대학|용인세브란스|병원', 인천광역시의료원백령병원: '인천광역시|의료원|⏎백령병원', 동남권원자력의학원: '동남권|원자력의학원', 한국원자력의학원원자력병원: '한국원자력|의학원|원자력병원' };
  function fold(s) {
    if (s.length <= WIDE) return s;
    const cut = (ODD[s] ?? s.replace(/ (?=\S)/g, ' |').replace(/(?=\()/g, '|').replace(/^(강동|노원|분당|세종|양산|칠곡|화순|대전|의정부|대구(?=가톨릭)|창원(?=경상)|가톨릭(?=관동))(?=\S*대학교)/, '$1|⏎').replace(/^(\S{2}(?:광역시|특별시|특별자치도|[남북]도)|경기도|\S{2}군(?=보건의료원))/, '$1|').replace(/(대학교|의과대학|부속|세브란스(?=기독)|경기도\|의료원|광역시\|의료원)(?=[^|])/g, '$1|').replace(/성균관대학/, '$&|').replace(/베스티안(?=\S)/, '$&|')).split('|').filter(Boolean);
    const parts = cut.flatMap(p => p.trim().length <= WIDE ? [p] : p.split(/(?=세브란스병원|종합병원|기독병원|성모병원|가톨릭병원|(?<!종합|기독|성모|가톨릭|세브란스)병원$|의료원$)/)), out = [''];
    for (const p of parts) if (out.at(-1) && (p[0] === '⏎' || (out.at(-1) + p).trim().length > WIDE)) out.push(p.replace('⏎', '')); else out[out.length - 1] += p;
    return out.map(x => x.trim()).join('⏎');
  }

  function values(r, H, now) {
    const dep = `${r.sido} 구급상황관리센터`, hosp = id => H.find(h => h.id === id) ?? {}, name = id => plain(hosp(id).name ?? '이름 모르는 병원');
    const unit = plain(r.unit), log = [...r.log].sort((a, b) => a.pressed - b.pressed), good = log.filter(l => !l.reopened);   // reopened = 결과를 고쳐 무르게 된 전화
    const end = l => l.ended ?? l.pressed, no = good.filter(l => l.result === 'no'), yes = good.filter(l => l.result === 'yes').at(-1), ids = [...new Set(good.map(l => l.hid))], noIds = [...new Set(no.map(l => l.hid))];
    // 조치사항: 시도 구급상황관리센터 단계까지는 전화한 병원을 한 줄씩. 중앙에 지원을 요청한 뒤의 거부 병원은 표에만 넣는다(취소한 요청은 치지 않음)
    const st = L.stage(r), cut = Math.min(...[st.help, st.join, st.ncall, st.njoin].filter(Boolean).map(s => s.at)), later = no.filter(l => l.pressed >= cut);
    const STEP = { take: `${dep} 병원 선정 시작`, help: `${CENTER} 지원 요청`, cancel: `${CENTER} 지원 요청 취소`, join: `${CENTER} 지원 시작`, ncall: `${NEMC} 지원 요청`, ncancel: `${NEMC} 지원 요청 취소`, njoin: `${NEMC} 지원 시작` };
    const line = l => { const again = good.some(x => x.hid === l.hid && x.pressed < l.pressed) ? ' 다시 전화,' : '', why = plain(L.whyText(l)); return `${name(l.hid)}${again} ${l.result === 'yes' ? `수용 가능 확인 (${short(l.org)})` : l.result ? `수용 불가${why && ` (${why})`}` : '결과 없음'}`; };
    const acts = [{ t: TIME, x: `${FIX} (신고접수, 현장 도착)` }, ...[{ at: r.made, x: `${unit} 병원 선정 요청`, big: 1 }, ...(r.steps ?? []).filter(s => STEP[s.act]).map(s => ({ at: s.at, x: STEP[s.act], big: 1 })),
      ...(later.length ? [{ at: cut + 1, t: [...new Set([later[0], later.at(-1)].map(l => hm(l.pressed)))].join('~'), x: '이후 병원별 확인 내용은 참고 표에 기재' }] : []),
      ...log.filter(l => (!l.reopened || l.result === 'yes') && !later.includes(l)).flatMap(l => [{ at: l.result === 'yes' ? end(l) : l.pressed, x: line(l), big: l.result === 'yes' }, ...(l.reopened ? [{ at: l.reopened, x: `${name(l.hid)} 수용 가능 취소`, big: 1 }] : [])])].sort((a, b) => a.at - b.at).map(m => ({ t: m.t ?? hm(m.at), x: m.x, big: !!m.big }))];
    acts.push({ t: TIME, x: `${FIX} (현장 출발, 병원 도착, 환자 인계)` });
    // 지연사유 초안
    const who = [unit, ...((r.steps ?? []).some(s => s.act === 'take') || log.some(l => l.org === dep) ? [dep] : []), ...(L.stage(r).join ? [CENTER] : []), ...(L.stage(r).njoin ? [NEMC] : [])], tally = {};
    for (const id of noIds) for (const c of new Set(no.filter(l => l.hid === id).flatMap(l => [...(l.why ?? '')]))) if (L.WHY[c] && c !== 'z') tally[L.WHY[c]] = (tally[L.WHY[c]] ?? 0) + 1;
    const why = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${t} ${n}곳`).join(', '), min = yes ? Math.max(0, Math.floor(end(yes) / 60000) - Math.floor(r.made / 60000)) : 0, took = [min >= 60 && `${Math.floor(min / 60)}시간`, (min % 60 || min < 60) && `${min % 60}분`].filter(Boolean).join(' ');
    const reason = !noIds.length ? FIX : `${FIX} (환자 상태) ${who.join(', ')}에서 병원 ${ids.length}곳에 수용 여부를 확인하였으나 ${noIds.length}곳이 수용 불가로 답하여 병원 선정이 늦어짐.${why && ` 주된 이유는 ${why}.`}` + (yes ? ` 병원 선정 요청 후 ${took} 만에 ${name(yes.hid)} 수용 가능 확인.` : '');
    // 점선 상자 마지막 문장: 중앙에 요청했으면 요청하기 전까지 확인한 병원만 센다
    const early = good.filter(l => l.pressed < cut), eIds = [...new Set(early.map(l => l.hid))], eNo = eIds.filter(id => early.some(l => l.hid === id && l.result === 'no')).length, area = [...new Set(eIds.map(id => hosp(id).sido).filter(Boolean))];
    const then = s => s && !good.some(l => l.pressed >= cut && l.pressed < s.at), asked = [then(st.help) && CENTER, then(st.ncall) && NEMC].filter(Boolean).join(', '), seen = eIds.length && `${area.slice(0, 4).join('·')}${area.length > 4 ? ' 등 전국' : ''} ${eIds.length}개소 응급의료센터(기관) 확인`, bad = eNo === eIds.length ? '모두 수용 불가' : `${eNo}개소 수용 불가`;
    // 확인한 곳은 실제로 전화한 기관을 적는다: 천안구급대와 충남 구급상황관리센터
    const full = o => plain(o).replace('중앙 구급상황', '중앙구급상황'), org = o => full(o) === unit ? short(o) : full(o), by = [...new Set([unit, dep, ...early.map(l => full(l.org))])].filter(o => early.some(l => full(l.org) === o)).map(org);
    const and = s => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '과 ' : '와 '; }, callers = by.map((s, i) => s + (i === by.length - 1 ? '' : i === by.length - 2 ? and(s) : ', ')).join('');
    const box = !seen ? (asked ? `${dep} ${asked}에 수용가능병원 확인 요청.` : FIX) : `${callers} ${seen}, ${eNo ? bad : '수용 불가 없음'}${asked ? `로 ${asked}에 수용가능병원 확인 요청.` : yes ? `, ${name(yes.hid)} 수용 가능 확인.` : '.'}`.replace('수용 불가 없음로 ', '');
    // 거부 병원 표: 병원마다 한 줄, 다시 전화한 시각은 비고에
    let last = ''; const table = noIds.map(id => ({ id, all: good.filter(l => l.hid === id) })).sort((a, b) => a.all[0].pressed - b.all[0].pressed).map(({ id, all }, i) => {
      const h = hosp(id), d = md(all[0].pressed), at = t => (md(t) === d ? '' : md(t) + ' ') + hm(t), txt = [...new Set(all.map(l => plain(L.whyText(l))).filter(Boolean))].join(' / ');
      const o = { NO: i + 1, SIDO: h.sido ?? '', DATE: d === last ? '' : d, TIME: hm(all[0].pressed), NAME: name(id), KIND: L.LEVEL[h.lv] ?? '', WHY: txt || FIX, ETC: short(all[0].org) + all.slice(1).map(l => `⏎${at(l.pressed)} ${short(l.org)}${l.result === 'yes' ? ' 수용 가능' : l.result ? '' : ' 결과 없음'}`).join('') }; last = d; return o;
    });
    // 환자 탭에 적은 것이 있으면 채우고, 없는 것만 파랗게 둔다. 활력징후는 현장 도착 뒤의 상태이므로 처음 잰 것
    const pt = k => plain(r.pt?.[k]?.v).trim(), v1 = r.vital?.[0] ?? {}, num = (x, zero) => x === undefined ? `⟦${zero}⟧` : String(x), ro = s => { const c = s.charCodeAt(s.length - 1) - 0xac00; return s.endsWith('⟧') || s.endsWith(')') || (c >= 0 && c < 11172 && (c % 28 === 0 || c % 28 === 8)) ? '로' : c >= 0 && c < 11172 ? '으로' : '(으)로'; };
    const whom = [pt('age'), pt('kind') === 'm' ? '산모' : pt('sex')].filter(Boolean).join(' '), told = pt('cc'), aware = pt('avpu').replace(' / ', ', '), sick = pt('detail') || pt('cc');
    const said = whom || told ? [whom || `${FIX} (나이, 성별)`, told || `${FIX} (증상)`].join(' ') : `${FIX} (나이, 성별, 증상)`, found = aware || sick ? [aware ? `의식 ${aware}` : `${FIX} (의식)`, sick || `${FIX} (증상)`].join(', ') : `${FIX} (의식, 증상)`;
    const what = whom || told ? said : `${FIX} (나이/성별/증상)`;
    return { WHAT: what, DAY: day(now), ROOM: `${r.sido} 119종합상황실`, DATE: day(r.made), UNIT: unit, BOX1: `${r.sido}119상황실 신고 접수, ${said}${ro(said)} 신고.`, BOX2: `구급차량(${unit}) 출동 및 현장도착 후 환자상태 확인한 바 ${found} 확인`,
      BOX3: `*혈압 ${v1.sys === undefined || v1.dia === undefined ? '⟦000/00⟧' : `${v1.sys}/${v1.dia}`}mmHg, 맥박 ${num(v1.hr, '00')}회, 호흡 ${num(v1.rr, '00')}회, 체온 ${num(v1.bt, '00.0')}℃, 산소포화도 ${num(v1.sp, '00')}%`, BOX4: box, REASON: reason, acts, table };
  }

  const safe = s => String(s).replace(/[\u0000-\u001f]+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const RUN = /<hp:run charPrIDRef="(\d+)"><hp:t>([^<]*)<\/hp:t><\/hp:run>/g, CUT = /(⟦[^⟧]*⟧|수정필요)/;
  const BLANK = '수정필요 (나이/성별/증상)';   // 빈 서식의 개요 칸. 서식 파일은 따로 받으므로 자리표시를 넣지 않는다(열어 둔 옛 화면에서도 맞게)
  function build(form, v) {
    const put = (xml, map) => xml.replace(/\{\{(\w+)\}\}/g, (all, k) => k in map ? map[k] : all), esc = o => Object.fromEntries(Object.entries(o).map(([k, s]) => [k, safe(s)]));
    const mark = xml => xml.replace(RUN, (all, id, text) => !CUT.test(text) ? all : text.split(CUT).filter(Boolean).map(t => `<hp:run charPrIDRef="${CUT.test(t) ? form.blue[id] : id}"><hp:t>${t.replace(/[⟦⟧]/g, '')}</hp:t></hp:run>`).join(''));
    const act = a => a.big ? form.act.replace(/charPrIDRef="21"(><hp:t>\{\{X)/, 'charPrIDRef="34"$1') : form.act;   // 요청·시작·수용 가능은 진하게(시각과 같은 모양)
    const { acts, table, ...rest } = v, rows = table.length ? table : [{ NO: '', SIDO: '', DATE: '', TIME: '', NAME: '없음', KIND: '', WHY: '', ETC: '' }], n = rows.length;
    const map = { ...esc(rest), ACTS: acts.map(a => put(a.t.length > 7 ? act(a).replace(/<hp:tab [^>]*>/, ' ') : act(a), esc({ T: a.t, X: a.x }))).join(''), ROWS: n + 1, HIGH: 2836 + n * 2866, TABLE: rows.map((o, i) => put(form.rows[i === n - 1 ? 2 : i ? 1 : 0], { ...esc(o), NAME: safe(fold(String(o.NAME))).replace(/⏎/g, '<hp:lineBreak/>'), ETC: safe(o.ETC).replace(/⏎/g, '<hp:lineBreak/>'), R: i + 1 })).join('') };
    return form.files.map(f => ({ name: f.name, data: new TextEncoder().encode(f.name === 'Contents/section0.xml' ? mark(put(f.text.replace(BLANK, '{{WHAT}}'), map)) : f.text) }));
  }
  // 압축하지 않는 zip. 한글 파일은 mimetype이 맨 앞에 있어야 한다
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files, now) {
    const d = new Date(now), T = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, D = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(), out = [], dir = []; let at = 0;
    const pack = a => { const b = new Uint8Array(a.reduce((s, [n]) => s + n, 0)); let p = 0; for (const [n, v] of a) for (let i = 0; i < n; i++) b[p++] = Math.floor(v / 2 ** (8 * i)) & 255; return b; };
    for (const f of files) {
      const n = new TextEncoder().encode(f.name), c = [[2, 20], [2, 0x0800], [2, 0], [2, T], [2, D], [4, crc(f.data)], [4, f.data.length], [4, f.data.length], [2, n.length], [2, 0]];
      dir.push(pack([[4, 0x02014b50], [2, 20], ...c, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); const h = pack([[4, 0x04034b50], ...c]); out.push(h, n, f.data); at += h.length + n.length + f.data.length;
    }
    const size = dir.reduce((s, x) => s + x.length, 0), all = [...out, ...dir, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], b = new Uint8Array(at + size + 22); let p = 0; for (const x of all) { b.set(x, p); p += x.length; } return b;
  }
  const fileName = (r, now) => { const d = new Date(now); return `이송지연보고_${r.sido}_${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}.hwpx`; };
  const api = { fold, values, build, zip, fileName, make: (form, r, H, now) => zip(build(form, values(r, H, now)), now) };
  if (typeof module !== 'undefined') module.exports = api; else root.REPORT = api;
})(globalThis);
