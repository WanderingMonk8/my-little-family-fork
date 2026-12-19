// My Little Family — backend
// State is stored in chat-scoped variables (userId not needed); the active chat is tracked via events;
// an interceptor just before generation automatically injects the pet's status into the prompt (narrative integration) + occasional life events.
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
function stage(days) { return days < 90 ? 'Baby' : days < 365 ? 'Young' : days < 2555 ? 'Adult' : 'Senior'; }
function summary(s) {
  if (!s.pet) return 'No shared pet has been registered in this chat yet.';
  const p = s.pet, days = ageDays(p.birthDate);
  return [
    `Shared pet: ${p.name} (${p.speciesLabel || p.species}${p.breed ? ', ' + p.breed : ''})`,
    `Birthday: ${p.birthDate}, age: about ${days} days, growth stage: ${stage(days)}, personality: ${p.personality || 'not set'}`,
    `Status: mood ${s.care.mood}/100, health ${s.care.health}/100, energy ${s.care.energy}/100, fullness ${s.care.hunger}/100`,
    `Bond: character ${s.bond.character}/100, user ${s.bond.user}/100`,
    `Recent log: ${s.diary.slice(-3).map(x => x.date + ' ' + x.text).join(' / ') || 'none'}`,
    `This pet, ${p.name}, is actually present in the current scene. When it fits the situation, feel free to have them appear or be mentioned naturally, and you may react in line with their current state and recent activities (they recognize the character and the user separately). However, do not force them in, do not invent events that are not recorded, and do not decide the user's actions, feelings, or dialogue for them.`
  ].join('\n');
}
function log(s, text, type = 'Daily') {
  s.diary.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), date: today(), type, text: String(text).slice(0, 500) });
  s.diary = s.diary.slice(-150);
}

// ── Life events (pet-only actions; never force user/character actions) ──
const EVENTS = [
  { t: '{n} stretched out and took a long nap in a sunny spot.', care: { energy: 7, mood: 2 } },
  { t: '{n} spent a long while watching the sparrows outside the window.', care: { mood: 4 } },
  { t: '{n} was caught sneaking after the bag of treats.', care: { mood: 3, hygiene: -2 } },
  { t: '{n} found an empty box and hopped right inside.', care: { mood: 5 } },
  { t: '{n} flopped onto their back and rolled around, showing their belly.', care: { mood: 3 }, bond: 3 },
  { t: '{n} chased their own tail in circles.', care: { energy: -4, mood: 5 } },
  { t: '{n} fetched their favorite toy and showed it off proudly.', care: { mood: 5 }, bond: 3 },
  { t: '{n} quietly groomed and tidied their fur.', care: { hygiene: 6 } },
  { t: '{n} kneaded a soft cushion with their front paws.', care: { mood: 4 } },
  { t: '{n} waited by the door and nodded off.', care: { energy: 3, mood: 1 } },
  { t: '{n} sneezed and startled themself.', care: { mood: 2 } },
  { t: '{n} almost tipped over the water bowl, then paused.', care: { mood: 2, hydration: -3 } },
  { t: '{n} burrowed under the blanket and settled in.', care: { energy: 5, mood: 3 } },
  { t: '{n} perked up their ears at a rustling sound.', care: { mood: 2 } }
];
function applyEvent(s, ev) {
  for (const [k, v] of Object.entries(ev.care || {})) s.care[k] = clamp(s.care[k] + v);
  if (ev.bond) { const who = Math.random() < 0.5 ? 'user' : 'character'; s.bond[who] = clamp(s.bond[who] + ev.bond); }
  const text = ev.t.replace('{n}', s.pet.name);
  log(s, text, 'Event');
  s.lastEventAt = Date.now();
  return text;
}
function maybeAutoEvent(s) {
  if (!s.pet) return null;
  if (Date.now() - (s.lastEventAt || 0) < 9 * 60 * 1000) return null; // 9-minute cooldown
  if (Math.random() > 0.28) return null;
  return applyEvent(s, EVENTS[Math.floor(Math.random() * EVENTS.length)]);
}

// ── Active chat tracking ──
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

// ── Narrative integration: inject the pet's status as a system message just before generation (no preset edits needed) ──
try {
  spindle.registerInterceptor(async (messages, context) => {
    try {
      const chatId = context && context.chatId;
      if (!chatId) return messages;
      const s = await loadStateByChat(chatId);
      if (!s.pet) return messages;
      const ev = maybeAutoEvent(s);          // occasionally trigger a life event
      if (ev) { try { await save(chatId, s); } catch (e) {} }
      const injected = { role: 'system', content: '[Our Little Family — the pet in this chat]\n' + summary(s) };
      return { messages: [injected, ...messages], breakdown: [{ messageIndex: 0, name: 'My Little Family — Pet Status' }] };
    } catch (e) { return messages; }
  }, 60);
} catch (e) { spindle.log && spindle.log.error && spindle.log.error('[My Little Family] failed to register interceptor: ' + e); }

const CARE_ACTIONS = {
  feed:   { text: 'served a meal',                                care: { hunger: 25, mood: 3 },            bond: 2 },
  water:  { text: 'gave fresh water',                             care: { hydration: 30 },                 bond: 1 },
  walk:   { text: 'went for a walk together',                     care: { mood: 12, energy: -8, hunger: -5 }, bond: 5 },
  play:   { text: 'played together',                              care: { mood: 14, energy: -10 },          bond: 4 },
  cuddle: { text: 'gently petted and bonded',                     care: { mood: 8 },                       bond: 4 },
  rest:   { text: 'helped them rest comfortably',                 care: { energy: 20, mood: 2 },            bond: 1 },
  clean:  { text: 'cleaned the living space and kept it hygienic', care: { hygiene: 20 },                   bond: 1 }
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
      if (state.pet) throw new Error('This chat already has a pet.');
      const p = payload.pet || {};
      if (!String(p.name || '').trim() || !p.species) throw new Error('Please enter a name and animal species.');
      state.pet = {
        name: String(p.name).trim().slice(0, 30), species: String(p.species),
        speciesLabel: String(p.speciesLabel || p.species), breed: String(p.breed || '').slice(0, 60),
        sex: String(p.sex || 'Unknown'), birthDate: p.birthDate || today(), adoptedAt: today(),
        personality: String(p.personality || 'Still getting to know each other').slice(0, 100)
      };
      log(state, `Welcomed ${state.pet.name} into the family and started caring for them together.`, 'First Meeting');
    } else {
      if (!state.pet) throw new Error('Please register a pet for this chat first.');
      if (payload.type === 'care') {
        const a = CARE_ACTIONS[payload.action];
        if (!a) throw new Error('Unknown care action.');
        for (const [k, v] of Object.entries(a.care)) state.care[k] = clamp(state.care[k] + v);
        const actor = payload.actor === 'character' ? 'character' : 'user';
        state.bond[actor] = clamp(state.bond[actor] + a.bond);
        log(state, `${actor === 'character' ? 'The character' : 'The user'} looked after ${state.pet.name} — ${a.text}.`, 'Care');
      } else if (payload.type === 'diary') {
        const note = String(payload.text || '').trim();
        if (!note) throw new Error('Please enter something to record.');
        log(state, note, String(payload.category || 'Daily').slice(0, 20));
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
    reply({ type: 'error', requestId: payload && payload.requestId, message: (err && err.message) || 'An error occurred while processing.' }, userId);
  }
});

spindle.log.info('My Little Family backend ready (interceptor + life events).');
