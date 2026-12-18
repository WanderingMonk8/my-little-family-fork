// My Little Companion — backend
// 대화방별 공동 반려동물. 상태는 chat-scoped 변수에 저장(= userId 불필요),
// 활성 채팅은 이벤트로 추적(operator-scoped에서도 안전), 응답은 브로드캐스트 허용.
const STATE_KEY = 'mlc_pet_state';
const PROMPT_KEY = 'companion_pet';

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const fresh = () => ({
  version: 1, pet: null,
  care: { hunger: 70, hydration: 75, energy: 80, mood: 80, hygiene: 85, health: 100 },
  bond: { character: 0, user: 0 }, diary: [], likes: [], dislikes: [],
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
});
const clamp = n => Math.max(0, Math.min(100, Number(n) || 0));
function normalize(value) {
  const d = fresh();
  if (!value || typeof value !== 'object') return d;
  return {
    ...d, ...value,
    care: { ...d.care, ...(value.care || {}) },
    bond: { ...d.bond, ...(value.bond || {}) },
    diary: Array.isArray(value.diary) ? value.diary.slice(-150) : [],
    likes: Array.isArray(value.likes) ? value.likes : [],
    dislikes: Array.isArray(value.dislikes) ? value.dislikes : []
  };
}
function ageDays(date) {
  const birth = new Date(date + 'T00:00:00');
  const now = new Date(today() + 'T00:00:00');
  return Number.isNaN(birth.getTime()) ? 0 : Math.max(0, Math.floor((now - birth) / 86400000));
}
function stage(days) { return days < 90 ? '아기' : days < 365 ? '유년기' : days < 2555 ? '성체' : '노년기'; }
function summary(s) {
  if (!s.pet) return '이 대화방에는 아직 공동 반려동물이 등록되지 않았다.';
  const p = s.pet, days = ageDays(p.birthDate);
  return [
    `공동 반려동물: ${p.name} (${p.speciesLabel || p.species}${p.breed ? ', ' + p.breed : ''})`,
    `생일: ${p.birthDate}, 나이: 약 ${days}일, 성장 단계: ${stage(days)}, 성격: ${p.personality || '미설정'}`,
    `상태: 기분 ${s.care.mood}/100, 건강 ${s.care.health}/100, 에너지 ${s.care.energy}/100, 포만감 ${s.care.hunger}/100`,
    `유대감: 캐릭터 ${s.bond.character}/100, 유저 ${s.bond.user}/100`,
    `최근 기록: ${s.diary.slice(-3).map(x => x.date + ' ' + x.text).join(' / ') || '없음'}`,
    '펫은 캐릭터와 유저를 구분해 인식한다. 기록되지 않은 행동이나 사건을 사실처럼 지어내지 않는다.'
  ].join('\n');
}
function log(s, text, type = '일상') {
  s.diary.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), date: today(), type, text: String(text).slice(0, 500) });
  s.diary = s.diary.slice(-150);
}

// ── 활성 채팅 추적: 이벤트는 operator-scoped에서도 안전하게 chatId를 준다 ──
let lastChatId = null;
function track(p) { if (p && typeof p.chatId === 'string' && p.chatId) lastChatId = p.chatId; }
for (const ev of ['CHAT_SWITCHED', 'CHAT_CHANGED', 'MESSAGE_SENT', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED']) {
  try { spindle.on(ev, track); } catch (e) { /* 일부 이벤트 권한/버전 차이 무시 */ }
}

async function resolveChatId(payload, userId) {
  if (payload && typeof payload.chatId === 'string' && payload.chatId) return payload.chatId;
  if (lastChatId) return lastChatId;
  // 콜드스타트 폴백 — 절대 throw하지 않음(두 시그니처 모두 시도)
  try { const c = await spindle.chats.getActive(userId); if (c && c.id) return (lastChatId = c.id); } catch (e) {}
  try { const c = await spindle.chats.getActive(); if (c && c.id) return (lastChatId = c.id); } catch (e) {}
  return null;
}
async function loadState(chatId) {
  let raw = null;
  try { raw = await spindle.variables.chat.get(chatId, STATE_KEY); } catch (e) { raw = null; }
  try { return raw ? normalize(JSON.parse(raw)) : fresh(); } catch (e) { return fresh(); }
}
async function save(chatId, s) {
  s.updatedAt = new Date().toISOString();
  await spindle.variables.chat.set(chatId, STATE_KEY, JSON.stringify(s));
  // 캐릭터가 프롬프트에서 펫을 기억하도록 요약을 chat 변수로 노출 → {{getchatvar::companion_pet}}
  try { await spindle.variables.chat.set(chatId, PROMPT_KEY, summary(s)); } catch (e) {}
}
function reply(msg, userId) {
  // userId가 있으면 그 유저에게, 없으면 생략(브로드캐스트) — 1인 셀프호스팅에서 안전
  spindle.sendToFrontend(msg, userId && String(userId).length ? userId : undefined);
}

const CARE_ACTIONS = {
  feed:   { text: '밥을 챙겨 주었다',            care: { hunger: 25, mood: 3 },            bond: 2 },
  water:  { text: '신선한 물을 갈아 주었다',       care: { hydration: 30 },                 bond: 1 },
  walk:   { text: '함께 산책했다',               care: { mood: 12, energy: -8, hunger: -5 }, bond: 5 },
  play:   { text: '함께 놀아 주었다',            care: { mood: 14, energy: -10 },          bond: 4 },
  cuddle: { text: '부드럽게 쓰다듬고 교감했다',     care: { mood: 8 },                       bond: 4 },
  rest:   { text: '편히 쉴 수 있도록 도왔다',       care: { energy: 20, mood: 2 },            bond: 1 },
  clean:  { text: '생활 공간과 위생을 정리했다',     care: { hygiene: 20 },                   bond: 1 }
};

spindle.onFrontendMessage(async (payload, userId) => {
  try {
    if (!payload || typeof payload.type !== 'string') return;
    const chatId = await resolveChatId(payload, userId);
    if (!chatId) {
      return reply({ type: 'state', requestId: payload.requestId, chatAvailable: false }, userId);
    }
    const state = await loadState(chatId);

    if (payload.type === 'load') {
      return reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state }, userId);
    }

    if (payload.type === 'create') {
      if (state.pet) throw new Error('이 대화방에는 이미 반려동물이 있습니다.');
      const p = payload.pet || {};
      if (!String(p.name || '').trim() || !p.species) throw new Error('이름과 동물 종류를 입력해 주세요.');
      state.pet = {
        name: String(p.name).trim().slice(0, 30), species: String(p.species),
        speciesLabel: String(p.speciesLabel || p.species), breed: String(p.breed || '').slice(0, 60),
        sex: String(p.sex || '미상'), birthDate: p.birthDate || today(), adoptedAt: today(),
        personality: String(p.personality || '아직 알아가는 중').slice(0, 100)
      };
      log(state, `${state.pet.name}을(를) 가족으로 맞이했다. 함께 돌보기 시작했다.`, '첫 만남');
    } else {
      if (!state.pet) throw new Error('먼저 이 대화방의 반려동물을 등록해 주세요.');
      if (payload.type === 'care') {
        const a = CARE_ACTIONS[payload.action];
        if (!a) throw new Error('알 수 없는 돌봄 행동입니다.');
        for (const [k, v] of Object.entries(a.care)) state.care[k] = clamp(state.care[k] + v);
        const actor = payload.actor === 'character' ? 'character' : 'user';
        state.bond[actor] = clamp(state.bond[actor] + a.bond);
        log(state, `${actor === 'character' ? '캐릭터' : '유저'}가 ${state.pet.name}에게 ${a.text}.`, '돌봄');
      } else if (payload.type === 'diary') {
        const note = String(payload.text || '').trim();
        if (!note) throw new Error('기록할 내용을 입력해 주세요.');
        log(state, note, String(payload.category || '일상').slice(0, 20));
      } else {
        return; // 알 수 없는 타입은 무시
      }
    }

    await save(chatId, state);
    reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state }, userId);
  } catch (err) {
    spindle.log.error('[My Little Companion] ' + (err && err.stack ? err.stack : err));
    reply({ type: 'error', requestId: payload && payload.requestId, message: (err && err.message) || '처리 중 오류가 발생했습니다.' }, userId);
  }
});

spindle.log.info('My Little Companion backend ready (event-tracked chat, chat-scoped storage).');
