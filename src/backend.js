const STATE_KEY = 'mlc_pet_state';
const PROMPT_KEY = 'companion_pet';

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
};
const fresh = () => ({
  version: 1, pet: null,
  care: { hunger:70, hydration:75, energy:80, mood:80, hygiene:85, health:100 },
  bond: { character:0, user:0 }, diary:[], likes:[], dislikes:[],
  createdAt:new Date().toISOString(), updatedAt:new Date().toISOString()
});
const clamp = n => Math.max(0, Math.min(100, Number(n)||0));
function normalize(value) {
  const d = fresh();
  if (!value || typeof value !== 'object') return d;
  return {...d,...value,care:{...d.care,...value.care},bond:{...d.bond,...value.bond},
    diary:Array.isArray(value.diary)?value.diary.slice(-150):[],
    likes:Array.isArray(value.likes)?value.likes:[],dislikes:Array.isArray(value.dislikes)?value.dislikes:[]};
}
function ageDays(date) {
  const birth = new Date(date+'T00:00:00');
  const now = new Date(today()+'T00:00:00');
  return Number.isNaN(birth.getTime()) ? 0 : Math.max(0,Math.floor((now-birth)/86400000));
}
function summary(s) {
  if (!s.pet) return '이 대화방에는 아직 공동 반려동물이 등록되지 않았다.';
  const p=s.pet, days=ageDays(p.birthDate);
  const stage=days<90?'아기':days<365?'유년기':days<2555?'성체':'노년기';
  return [
    `공동 반려동물: ${p.name} (${p.speciesLabel||p.species}${p.breed?', '+p.breed:''})`,
    `생일: ${p.birthDate}, 나이: 약 ${days}일, 성장 단계: ${stage}, 성격: ${p.personality||'미설정'}`,
    `상태: 기분 ${s.care.mood}/100, 건강 ${s.care.health}/100, 에너지 ${s.care.energy}/100`,
    `유대감: 캐릭터 ${s.bond.character}/100, 유저 ${s.bond.user}/100`,
    `최근 기록: ${s.diary.slice(-3).map(x=>x.date+' '+x.text).join(' / ')||'없음'}`,
    '기록되지 않은 행동이나 사건을 사실처럼 지어내지 않는다.'
  ].join('\n');
}
function log(s,text,type='일상') {
  s.diary.push({id:Date.now()+'-'+Math.random().toString(36).slice(2,7),date:today(),type,text:String(text).slice(0,500)});
  s.diary=s.diary.slice(-150);
}
async function load(userId) {
  // Operator-scoped extensions must resolve the active chat in the originating user's context.
  const chat=await spindle.chats.getActive(userId);
  if(!chat) return {chat:null,state:null};
  const raw=await spindle.variables.chat.get(chat.id,STATE_KEY);
  let state;
  try { state=raw?normalize(JSON.parse(raw)):fresh(); } catch { state=fresh(); }
  return {chat,state};
}
async function save(chatId,s) {
  s.updatedAt=new Date().toISOString();
  await spindle.variables.chat.set(chatId,STATE_KEY,JSON.stringify(s));
  await spindle.variables.chat.set(chatId,PROMPT_KEY,summary(s));
}
async function reply(userId,payload,s,chat) {
  await save(chat.id,s);
  spindle.sendToFrontend({type:'state',requestId:payload.requestId,chatAvailable:true,chatName:chat.name,state:s},userId);
}
spindle.onFrontendMessage(async (payload,userId)=>{
  try {
    if(!payload || typeof payload.type!=='string') return;
    const {chat,state}=await load(userId);
    if(payload.type==='load') {
      if(!chat) return spindle.sendToFrontend({type:'state',requestId:payload.requestId,chatAvailable:false},userId);
      return await reply(userId,payload,state,chat);
    }
    if(!chat) throw new Error('먼저 캐릭터 대화방을 열어 주세요.');
    if(payload.type==='create') {
      if(state.pet) throw new Error('이 대화방에는 이미 반려동물이 있습니다.');
      const p=payload.pet||{};
      if(!String(p.name||'').trim()||!p.species) throw new Error('이름과 동물 종류를 입력해 주세요.');
      state.pet={name:String(p.name).trim().slice(0,30),species:String(p.species),speciesLabel:String(p.speciesLabel||p.species),breed:String(p.breed||'').slice(0,60),sex:String(p.sex||'미상'),birthDate:p.birthDate||today(),adoptedAt:today(),personality:String(p.personality||'아직 알아가는 중').slice(0,100)};
      log(state,`${state.pet.name}을(를) 가족으로 맞이했다. 함께 돌보기 시작했다.`,'첫 만남');
    } else {
      if(!state.pet) throw new Error('먼저 이 대화방의 반려동물을 등록해 주세요.');
      if(payload.type==='care') {
        const actions={
          feed:{text:'밥을 챙겨 주었다',care:{hunger:25,mood:3},bond:2},
          water:{text:'신선한 물을 갈아 주었다',care:{hydration:30},bond:1},
          walk:{text:'함께 산책했다',care:{mood:12,energy:-8,hunger:-5},bond:5},
          play:{text:'함께 놀아 주었다',care:{mood:14,energy:-10},bond:4},
          cuddle:{text:'부드럽게 쓰다듬고 교감했다',care:{mood:8},bond:4},
          rest:{text:'편히 쉴 수 있도록 도왔다',care:{energy:20,mood:2},bond:1},
          clean:{text:'생활 공간과 위생을 정리했다',care:{hygiene:20},bond:1}
        };
        const a=actions[payload.action]; if(!a) throw new Error('알 수 없는 돌봄 행동입니다.');
        for(const [k,v] of Object.entries(a.care)) state.care[k]=clamp(state.care[k]+v);
        const actor=payload.actor==='character'?'character':'user';
        state.bond[actor]=clamp(state.bond[actor]+a.bond);
        log(state,`${actor==='character'?'캐릭터':'유저'}가 ${state.pet.name}에게 ${a.text}.`,'돌봄');
      } else if(payload.type==='diary') {
        const note=String(payload.text||'').trim(); if(!note) throw new Error('기록할 내용을 입력해 주세요.');
        log(state,note,String(payload.category||'일상').slice(0,20));
      }
    }
    await reply(userId,payload,state,chat);
  } catch(err) {
    spindle.log.error('[My Little Companion] '+(err?.stack||err));
    spindle.sendToFrontend({type:'error',requestId:payload?.requestId,message:err?.message||'처리 중 오류가 발생했습니다.'},userId);
  }
});
spindle.log.info('My Little Companion backend ready.');