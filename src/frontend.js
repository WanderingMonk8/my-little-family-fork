const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-8-4.5-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 10-8 10Z"/></svg>';
export function setup(ctx) {
  const tab = ctx.ui.registerDrawerTab({ id: 'companion', title: 'My Little Companion', shortName: '펫', description: '대화방별 공동 반려동물 돌보기와 육성일지', keywords: ['pet', 'companion', '반려동물', '펫', '육성'], headerTitle: '우리의 작은 가족', iconSvg: ICON });
  const style = ctx.dom.addStyle(`
    .mlc{color:var(--lumiverse-text);font-size:13px;padding:12px;max-width:760px;margin:auto;box-sizing:border-box}
    .mlc *{box-sizing:border-box}.mlc button,.mlc input,.mlc select,.mlc textarea{font:inherit}
    .mlc-card,.mlc-hero{border:1px solid var(--lumiverse-border);border-radius:14px;padding:13px;margin:10px 0;background:var(--lumiverse-fill-subtle)}
    .mlc-title{font-size:20px;font-weight:800;margin:5px 0}.mlc-muted{font-size:11px;color:var(--lumiverse-text-muted);line-height:1.5}
    .mlc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.mlc-row{display:flex;gap:7px;flex-wrap:wrap}
    .mlc-btn,.mlc-input,.mlc-select,.mlc-area{width:100%;border:1px solid var(--lumiverse-border);border-radius:9px;padding:9px;background:var(--lumiverse-bg,transparent);color:var(--lumiverse-text)}
    .mlc-btn{width:auto;cursor:pointer}.mlc-btn.primary{background:var(--lumiverse-primary);color:white}
    .mlc-label{display:block;margin:10px 0 5px;font-size:11px;color:var(--lumiverse-text-muted)}
    .mlc-stat{padding:8px;border-radius:9px;background:var(--lumiverse-bg,transparent)}.mlc-bar{height:6px;background:var(--lumiverse-fill);border-radius:8px;overflow:hidden}.mlc-bar i{display:block;height:100%;background:var(--lumiverse-primary)}
    .mlc-log{border-left:2px solid var(--lumiverse-border);padding:3px 0 8px 10px;margin:8px 0}.mlc-log p{white-space:pre-wrap;margin:4px 0}
  `);
  let state = null, available = false, view = 'home', busy = false, error = '';
  let currentChatId = null;
  let seq = 0; const pending = new Set();
  const root = document.createElement('div'); root.className = 'mlc'; tab.root.appendChild(root);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = (type, data = {}) => { const requestId = 'mlc-' + (++seq); pending.add(requestId); busy = true; error = ''; render(); ctx.sendToBackend({ type, requestId, chatId: currentChatId, ...data }); };
  const dateLabel = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('ko-KR') : '미설정';
  const age = d => d ? Math.max(0, Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d + 'T00:00:00').getTime()) / 86400000)) : 0;
  const stat = (label, n) => `<div class="mlc-stat"><b>${label} · ${n}/100</b><div class="mlc-bar"><i style="width:${Math.max(0, Math.min(100, Number(n) || 0))}%"></i></div></div>`;
  function createForm() {
    return `<section class="mlc-card"><b>새로운 가족을 맞이해요</b><p class="mlc-muted">이 대화방에서 캐릭터와 함께 키울 반려동물 한 마리를 등록합니다.</p><form id="mlc-create">
    <label class="mlc-label">이름 *</label><input class="mlc-input" name="name" maxlength="30" required>
    <label class="mlc-label">동물 종류 *</label><select class="mlc-select" name="species"><option value="dog">강아지</option><option value="cat">고양이</option><option value="rabbit">토끼</option><option value="guinea_pig">기니피그</option><option value="hamster">햄스터</option><option value="bird">조류</option><option value="other">기타</option></select>
    <label class="mlc-label">품종</label><input class="mlc-input" name="breed">
    <label class="mlc-label">생일</label><input class="mlc-input" type="date" name="birthDate" max="${new Date().toISOString().slice(0, 10)}">
    <label class="mlc-label">성별</label><select class="mlc-select" name="sex"><option>미상</option><option>암컷</option><option>수컷</option></select>
    <label class="mlc-label">성격 / 특징</label><input class="mlc-input" name="personality">
    <p><button class="mlc-btn primary" type="submit">우리 가족으로 맞이하기</button></p></form></section>`;
  }
  function home() {
    if (!available) return '<section class="mlc-card">먼저 캐릭터 대화방을 열어 주세요. 대화방을 열면 자동으로 불러옵니다. (안 되면 아래 새로고침)</section>';
    if (!state?.pet) return createForm();
    const p = state.pet, d = age(p.birthDate);
    return `<section class="mlc-hero"><div class="mlc-muted">OUR LITTLE FAMILY</div><div class="mlc-title">${esc(p.name)}</div><div>${esc(p.speciesLabel)} · ${esc(p.breed || '품종 미설정')} · 약 ${d}일</div><p class="mlc-muted">생일 ${dateLabel(p.birthDate)} · 입양일 ${dateLabel(p.adoptedAt)} · ${esc(p.sex)} · 성격 ${esc(p.personality || '미설정')}</p></section>
    <section class="mlc-card"><b>오늘의 컨디션</b><div class="mlc-grid">${stat('기분', state.care.mood)}${stat('건강', state.care.health)}${stat('포만감', state.care.hunger)}${stat('수분', state.care.hydration)}${stat('에너지', state.care.energy)}${stat('위생', state.care.hygiene)}</div></section>
    <section class="mlc-card"><b>우리와의 유대감</b><p class="mlc-muted">펫은 캐릭터와 유저를 구분해 인식해요.</p><div class="mlc-grid">${stat('캐릭터', state.bond.character)}${stat('유저', state.bond.user)}</div></section>
    <section class="mlc-card"><b>최근 일상</b>${state.diary.slice(-3).reverse().map(e => `<div class="mlc-log"><b>${dateLabel(e.date)} · ${esc(e.type)}</b><p>${esc(e.text)}</p></div>`).join('') || '<p class="mlc-muted">아직 기록이 없습니다.</p>'}</section>`;
  }
  function care() { return `<section class="mlc-card"><b>함께 돌보기</b><label class="mlc-label">돌본 사람</label><select id="mlc-actor" class="mlc-select"><option value="user">유저</option><option value="character">캐릭터</option></select><div class="mlc-grid">${[['feed', '🍚 밥 주기'], ['water', '💧 물 갈아주기'], ['walk', '🦮 산책'], ['play', '🧸 놀아주기'], ['cuddle', '🤲 쓰다듬기'], ['rest', '🛏️ 휴식 돕기'], ['clean', '🧼 위생 관리']].map(([k, v]) => `<button class="mlc-btn" data-care="${k}">${v}</button>`).join('')}</div><p class="mlc-muted">오프라인 경과만으로 건강이나 욕구 수치가 감소하지 않습니다.</p></section>`; }
  function diary() { return `<section class="mlc-card"><b>육성일지 기록</b><form id="mlc-diary"><label class="mlc-label">기록 종류</label><select class="mlc-select" name="category"><option>일상</option><option>특별한 추억</option><option>건강</option><option>성장</option></select><label class="mlc-label">내용</label><textarea class="mlc-area" name="text" maxlength="500" required></textarea><p><button class="mlc-btn primary">기록하기</button></p></form></section><section class="mlc-card"><b>전체 기록</b>${state.diary.slice().reverse().map(e => `<div class="mlc-log"><b>${dateLabel(e.date)} · ${esc(e.type)}</b><p>${esc(e.text)}</p></div>`).join('') || '<p class="mlc-muted">아직 기록이 없습니다.</p>'}</section>`; }
  function memories() { const a = state.diary.filter(e => ['특별한 추억', '첫 만남', '성장'].includes(e.type)); return `<section class="mlc-card"><b>소중한 순간들</b>${a.slice().reverse().map(e => `<div class="mlc-log"><b>✦ ${dateLabel(e.date)} · ${esc(e.type)}</b><p>${esc(e.text)}</p></div>`).join('') || '<p class="mlc-muted">아직 앨범에 담긴 순간이 없습니다.</p>'}</section>`; }
  function render() {
    if (!root.isConnected) tab.root.appendChild(root);
    const body = !state ? (available ? '<section class="mlc-card">불러오는 중…</section>' : home())
      : view === 'care' ? care() : view === 'diary' ? diary() : view === 'memories' ? memories() : home();
    root.innerHTML = `<header class="mlc-hero"><div class="mlc-muted">MY LITTLE COMPANION</div><div class="mlc-title">우리의 작은 가족 🐾</div><div class="mlc-muted">대화방마다 한 마리 · 캐릭터와 유저의 공동 육성</div></header>
      <nav class="mlc-row">${[['home', '펫 홈'], ['care', '돌보기'], ['diary', '육성일지'], ['memories', '추억 앨범']].map(([k, n]) => `<button class="mlc-btn" data-view="${k}" aria-pressed="${view === k}">${n}</button>`).join('')}</nav>
      ${busy ? '<p class="mlc-muted">저장 중…</p>' : ''}${error ? `<p role="alert" style="color:var(--lumiverse-danger,#e66)">${esc(error)}</p>` : ''}${body}
      <p class="mlc-row"><button class="mlc-btn" data-action="reload">새로고침</button></p>`;
  }
  const off = ctx.onBackendMessage(payload => {
    if (payload?.requestId) pending.delete(payload.requestId);
    busy = pending.size > 0;
    if (payload?.type === 'state') { state = payload.state || null; available = !!payload.chatAvailable; }
    if (payload?.type === 'error') error = payload.message || '처리 중 오류가 발생했습니다.';
    render();
  });
  // ── 활성 채팅 추적: 이벤트로 현재 chatId를 잡고, 바뀌면 다시 불러온다 ──
  const evUnsubs = [];
  const onChat = cid => {
    const next = (typeof cid === 'string' && cid) ? cid : null;
    if (next === currentChatId) return;
    currentChatId = next; view = 'home'; state = null;
    if (next) send('load'); else { available = false; render(); }
  };
  try { evUnsubs.push(ctx.events.on('CHAT_SWITCHED', p => onChat(p && p.chatId))); } catch (e) {}
  try { evUnsubs.push(ctx.events.on('CHAT_CHANGED', p => { if (p && typeof p.chatId === 'string' && p.chatId && p.chatId !== currentChatId) onChat(p.chatId); })); } catch (e) {}
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; render(); }
    else if (b.dataset.action === 'reload') send('load');
    else if (b.dataset.care) send('care', { action: b.dataset.care, actor: root.querySelector('#mlc-actor')?.value || 'user' });
  });
  root.addEventListener('submit', e => {
    if (e.target.id === 'mlc-create') {
      e.preventDefault(); const f = new FormData(e.target), species = f.get('species');
      const labels = { dog: '강아지', cat: '고양이', rabbit: '토끼', guinea_pig: '기니피그', hamster: '햄스터', bird: '조류', other: '기타' };
      send('create', { pet: { name: f.get('name'), species, speciesLabel: labels[species], breed: f.get('breed'), birthDate: f.get('birthDate') || new Date().toISOString().slice(0, 10), sex: f.get('sex'), personality: f.get('personality') } });
    } else if (e.target.id === 'mlc-diary') {
      e.preventDefault(); const f = new FormData(e.target); send('diary', { text: f.get('text'), category: f.get('category') });
    }
  });
  render(); send('load');
  return () => { off(); evUnsubs.forEach(u => { try { u(); } catch (e) {} }); style(); tab.destroy(); root.remove(); };
}
