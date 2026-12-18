// My Little Family — backend
// 상태는 chat-scoped 변수 저장(userId 불필요), 활성 채팅은 이벤트로 추적,
// 생성 직전 인터셉터로 펫 상황을 프롬프트에 자동 주입(서사 반영) + 종종 생활 이벤트.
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
  lastEventAt: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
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
    `이 반려동물 ${p.name}은(는) 지금 장면에 실제로 함께 있다. 상황이 맞으면 자연스럽게 등장시키거나 언급하고, 현재 상태·최근 일에 맞게 반응해도 좋다(캐릭터와 유저를 구분해 인식한다). 단, 억지로 끼워넣지 말고, 기록되지 않은 사건을 지어내지 말며, 유저의 행동·감정·대사는 대신 정하지 않는다.`
  ].join('\n');
}
function log(s, text, type = '일상') {
  s.diary.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), date: today(), type, text: String(text).slice(0, 500) });
  s.diary = s.diary.slice(-150);
}

// ── 생활 이벤트 (펫 단독 행동만, 유저/캐릭터 행동을 강제하지 않음) ──
const EVENTS = [
  { t: '{n}이(가) 햇볕 드는 자리에서 늘어지게 낮잠을 잤다.', care: { energy: 7, mood: 2 } },
  { t: '{n}이(가) 창밖의 참새를 한참 구경했다.', care: { mood: 4 } },
  { t: '{n}이(가) 몰래 간식 봉지를 노리다 들켰다.', care: { mood: 3, hygiene: -2 } },
  { t: '{n}이(가) 빈 상자를 발견하고 쏙 들어가 앉았다.', care: { mood: 5 } },
  { t: '{n}이(가) 발라당 누워 배를 보이며 뒹굴었다.', care: { mood: 3 }, bond: 3 },
  { t: '{n}이(가) 제 꼬리를 쫓아 빙글빙글 돌았다.', care: { energy: -4, mood: 5 } },
  { t: '{n}이(가) 좋아하는 장난감을 물어다 자랑했다.', care: { mood: 5 }, bond: 3 },
  { t: '{n}이(가) 조용히 그루밍하며 털을 골랐다.', care: { hygiene: 6 } },
  { t: '{n}이(가) 폭신한 방석을 앞발로 꾹꾹 눌렀다.', care: { mood: 4 } },
  { t: '{n}이(가) 문 앞에서 기다리다 꾸벅 졸았다.', care: { energy: 3, mood: 1 } },
  { t: '{n}이(가) 재채기를 하고 스스로 놀랐다.', care: { mood: 2 } },
  { t: '{n}이(가) 물그릇을 엎을 뻔하다 멈칫했다.', care: { mood: 2, hydration: -3 } },
  { t: '{n}이(가) 이불 속으로 파고들어 자리를 잡았다.', care: { energy: 5, mood: 3 } },
  { t: '{n}이(가) 바스락 소리에 귀를 쫑긋 세웠다.', care: { mood: 2 } }
];
function applyEvent(s, ev) {
  for (const [k, v] of Object.entries(ev.care || {})) s.care[k] = clamp(s.care[k] + v);
  if (ev.bond) { const who = Math.random() < 0.5 ? 'user' : 'character'; s.bond[who] = clamp(s.bond[who] + ev.bond); }
  const text = ev.t.replace('{n}', s.pet.name);
  log(s, text, '이벤트');
  s.lastEventAt = Date.now();
  return text;
}
function maybeAutoEvent(s) {
  if (!s.pet) return null;
  if (Date.now() - (s.lastEventAt || 0) < 9 * 60 * 1000) return null; // 9분 쿨다운
  if (Math.random() > 0.28) return null;
  return applyEvent(s, EVENTS[Math.floor(Math.random() * EVENTS.length)]);
}

// ── 활성 채팅 추적 ──
let lastChatId = null;
function track(p) { if (p && typeof p.chatId === 'string' && p.chatId) lastChatId = p.chatId; }
for (const ev of ['CHAT_SWITCHED', 'CHAT_CHANGED', 'MESSAGE_SENT', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED']) {
  try { spindle.on(ev, track); } catch (e) {}
}
async function resolveChatId(payload, userId) {
  if (payload && typeof payload.chatId === 'string' && payload.chatId) return payload.chatId;
  if (lastChatId) return lastChatId;
  try { const c = await spindle.chats.getActive(userId); if (c && c.id) return (lastChatId = c.id); } catch (e) {}
  try { const c = await spindle.chats.getActive(); if (c && c.id) return (lastChatId = c.id); } catch (e) {}
  return null;
}
async function loadStateByChat(chatId) {
  let raw = null;
  try { raw = await spindle.variables.chat.get(chatId, STATE_KEY); } catch (e) { raw = null; }
  try { return raw ? normalize(JSON.parse(raw)) : fresh(); } catch (e) { return fresh(); }
}
async function save(chatId, s) {
  s.updatedAt = new Date().toISOString();
  await spindle.variables.chat.set(chatId, STATE_KEY, JSON.stringify(s));
  try { await spindle.variables.chat.set(chatId, PROMPT_KEY, summary(s)); } catch (e) {}
}
function reply(msg, userId) { spindle.sendToFrontend(msg, userId && String(userId).length ? userId : undefined); }

// ── 서사 반영: 생성 직전 펫 상황을 시스템 메시지로 주입 (프리셋 수정 불필요) ──
try {
  spindle.registerInterceptor(async (messages, context) => {
    try {
      const chatId = context && context.chatId;
      if (!chatId) return messages;
      const s = await loadStateByChat(chatId);
      if (!s.pet) return messages;
      const ev = maybeAutoEvent(s);          // 종종 생활 이벤트 발생
      if (ev) { try { await save(chatId, s); } catch (e) {} }
      const injected = { role: 'system', content: '[우리의 작은 가족 — 이 대화방의 반려동물]\n' + summary(s) };
      return { messages: [injected, ...messages], breakdown: [{ messageIndex: 0, name: 'My Little Family — 펫 상황' }] };
    } catch (e) { return messages; }
  }, 60);
} catch (e) { spindle.log && spindle.log.error && spindle.log.error('[My Little Family] interceptor 등록 실패: ' + e); }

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
    if (!chatId) return reply({ type: 'state', requestId: payload.requestId, chatAvailable: false }, userId);
    const state = await loadStateByChat(chatId);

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
      } else if (payload.type === 'event') {
        applyEvent(state, EVENTS[Math.floor(Math.random() * EVENTS.length)]);
      } else {
        return;
      }
    }

    await save(chatId, state);
    reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state }, userId);
  } catch (err) {
    spindle.log.error('[My Little Family] ' + (err && err.stack ? err.stack : err));
    reply({ type: 'error', requestId: payload && payload.requestId, message: (err && err.message) || '처리 중 오류가 발생했습니다.' }, userId);
  }
});

spindle.log.info('My Little Family backend ready (interceptor + life events).');
