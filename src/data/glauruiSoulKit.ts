import {authoredEntry as e,operation as a,actions as act,condition as c} from './authoredKitTools';
/** 暴亂·格勞瑞（3994）專屬特性「暴」；只用通用積木，引擎不含本精靈名稱。
 * 暫定解釋（2026-12-11，待 Milk 確認；見檔尾註）：
 * - 階乘：先手或致命時，體力增傷倍率再 ×m!（m=當前狂怒之雷層數，1,2,6,24,120,720）。
 *   致命須於傷害計算前已知才可乘入：剝離保證致命（雙系招）與 16/16 必致命（第五技能）
 *   以旗標預判；自然 1/16 致命於傷害計算時才擲出，魂印收不到 on_hit，無法事後補乘——列為降級。
 * - 「體力恢復效果減少至100%」暫解為減少 100%（歸零）。
 * - 回合開始的麻痺 gate 省略：引擎無「上回合麻痺附加」事實可查。
 * - 「非強化類」暫以「非附屬類」實作（狂暴／雷解皆為附屬類）。
 * - 6 層永久變電系：change_type permanentBattle=true（typeLockedForBattle），下場不還原且不可被剝離／再變化；印記下場保留。
 * - 吸取：次數＝雙方已損失體力百分比合計（repeat_body 上限 100，超過部分無法表達）。
 * - 吸取於攻擊技能出手流程結束後無條件觸發（文本未設傷害條件），含未命中亦然。
 */
const soul=(text:string,trig:string,body:any[],order:number,cond:any[]=[])=>e(text,trig,body,order,'soulmark',true,cond);
export const GL_FURY={id:'glFury',name:'狂怒之雷',displayChar:'雷',unit:'道',description:'自身使用攻擊技能時依電／戰鬥克制剝離系別以保證致命；造成傷害後消耗1層為對手附加1層鳴鑾之罰，未造成傷害則獲得2層。下場保留，最多6層。達到6層時永久變為電系。',maxCount:6};
export const GL_PUNISH={id:'glPunish',name:'鳴鑾之罰',displayChar:'罰',unit:'層',description:'持有者的對手造成致命一擊傷害的攻擊結束時，自身消耗1層以受到本次攻擊所造成傷害值100%的百分比傷害；低於300則進入麻痺3回合。受到致死傷害的當回合與下回合，體力恢復效果減少100%，受到的百分比傷害提升30%。最高3層，下場保留。',maxCount:3};
const fury={...GL_FURY,side:'self',scope:'elf',persistsOffField:true};
const furyAtLeast=(n:number)=>c('mark_count',{side:'self',id:'glFury',op:'不小於',amount:n});
const furyBelow=(n:number)=>c('mark_count',{side:'self',id:'glFury',op:'低於',amount:n});
const punishAtLeast=(n:number)=>c('mark_count',{side:'opp',id:'glPunish',op:'不小於',amount:n});
const punishBelow=(n:number)=>c('mark_count',{side:'opp',id:'glPunish',op:'低於',amount:n});
const PUNISH_TEXT='鳴鑾之罰：持有者的對手造成致命一擊傷害的攻擊結束時，自身消耗1層以受到本次攻擊所造成傷害值100%的百分比傷害；此百分比傷害低於300則鳴鑾之罰令持有者進入麻痺3回合；自身受到致死傷害的當回合與下回合，體力恢復效果減少至100%，受到的百分比傷害提升30%；最高3層，下場保留';
const rule=(raw:string,trig:string,body:any[])=>({raw,trig,parsed:true,body});
export const punishProgram=()=>a('mark_program',{side:'opp',scope:'elf',mode:'add',count:1,maxCount:3,persistsOffField:true,id:'glPunish',name:'鳴鑾之罰',displayChar:'罰',unit:'層',description:PUNISH_TEXT,rules:[
  rule('持有者的對手造成致命一擊傷害的攻擊結束時，自身消耗1層以受到本次攻擊所造成傷害值100%的百分比傷害；低於300則進入麻痺3回合','damaged',[
    {cond:[c('event_crit')],acts:[a('mark_consume_current',{amount:1,tallySide:'self',tallyKey:'glPunishSpent'}),a('dmg_of_event',{ratio:1,type:'百分比'})]},
    {cond:[c('event_crit'),c('last_amount',{op:'低於',amount:300})],acts:[a('status',{side:'self',status:'麻痺',turns:3})]},
  ]),
  // 「受到致死傷害的當回合與下回合，體力恢復效果減少至100%，受到的百分比傷害提升30%」未實作：印記規則只允許同步結算動作（sequenceContract.ts:696 白名單），recovery_reduce_turns／dmg_mod_turns 皆不在白名單內，無法表達 2 回合效果。
]});
const gainFury=(amount=1)=>a('resource_mark_add',{...fury,amount});
const grantEntrance=[act(gainFury(1),punishProgram())];
/** 階乘表：m=1..6 → m! */
const FACT=[1,2,6,24,120,720];
const factItems=(extraActs:(m:number)=>any[])=>[1,2,3,4,5,6].map(m=>({cond:[furyAtLeast(m),furyBelow(m+1)],acts:extraActs(m)}));
/** 吸取：次數＝雙方已損失體力百分比合計（lastAmount），每次吸取對手最大體力 ratio。 */
const drainItems=(ratio:number)=>[
  act(a('hp_percent_sum',{basis:'lost'})),
  {cond:[punishBelow(1)],acts:[a('repeat_body',{from:'lastAmount',cap:100,body:[act(a('drain',{ratio}))]})]},
  {cond:[punishAtLeast(1),punishBelow(2)],acts:[a('repeat_body',{from:'lastAmount',cap:100,body:[act(a('drain',{ratio:ratio*2}))]})]},
  {cond:[punishAtLeast(2),punishBelow(3)],acts:[a('repeat_body',{from:'lastAmount',cap:100,body:[act(a('drain',{ratio:ratio*4}))]})]},
  {cond:[punishAtLeast(3)],acts:[a('repeat_body',{from:'lastAmount',cap:100,body:[act(a('drain',{ratio:ratio*8}))]})]},
];
const PEEL_TEXT='剝離系別以使當次攻擊必定打出致命一擊並附加狂暴／雷解';
export const GLAURUI_SOUL_KIT=[
  soul('戰鬥開始時自身獲得1道狂怒之雷；為對手附加1層鳴鑾之罰','battle_start',[...grantEntrance,act(a('flag_set',{key:'glEnterStart',value:true,thisRound:true}))],0),
  // 戰鬥開始即登場時只附加一次（同一時點）。
  soul('自身登場時獲得1道狂怒之雷；為對手附加1層鳴鑾之罰','entrance',[{cond:[c('player_state',{key:'glEnterStart',equals:true,thisRound:true,neg:true})],acts:grantEntrance[0].acts}],1),
  soul('對手登場時自身獲得1道狂怒之雷；為對手附加1層鳴鑾之罰','bench',[{cond:[c('owner_on_field')],acts:grantEntrance[0].acts}],2),
  // 回合開始：麻痺 gate 無事實可查故省略（降級）；非強化類暫以非附屬類實作。
  soul('回合開始時解除自身非強化類異常狀態與能力下降狀態並消除對手的護盾、護罩效果','round_start',[
    act(a('cure_status',{side:'self',cls:'非附屬類'}),a('stat_clear',{side:'self',kind:'down'}),a('clear_shield',{side:'opp',kind:'both'})),
  ],3),
  soul('狂怒之雷達到6層時自身屬性變為電系','round_start',[{cond:[furyAtLeast(6)],acts:[a('change_type',{side:'self',type:'電',permanentBattle:true})]}],4),
  // 先手旗標：供階乘致命分支與吸取翻倍分支去重（兩者皆為「先手或致命」，只觸發一次）。
  soul('使用攻擊技能時若為先手方記下先手旗標','self_attack',[{cond:[c('skill_kind',{kind:'攻擊'}),c('first')],acts:[a('flag_set',{key:'glFirstAttack',value:true,thisRound:true})]}],5),
  // 剝離：僅雙系攻擊技能（技能槽 0 斥空奔雷、3 王·塵螭流霆）；第五技能為純電系不適用。
  soul('使用攻擊技能時電系克制不低於戰鬥系則剝離戰鬥系以必定致命並附加3回合狂暴','self_attack',[
    {cond:[c('skill_slot',{index:0}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'不小於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'電'}),a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:0}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'低於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'戰鬥'}),a('crit_now',{}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],6),
  soul('使用攻擊技能時電系克制不低於戰鬥系則剝離戰鬥系以必定致命並附加3回合狂暴','self_attack',[
    {cond:[c('skill_slot',{index:3}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'不小於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'電'}),a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:3}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'低於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'戰鬥'}),a('crit_now',{}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],7),
  soul('狂怒之雷達到6層時使用攻擊技能必定致命並附加狂暴與雷解','self_attack',[
    {cond:[c('skill_slot',{index:0}),furyAtLeast(6)],acts:[a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:3}),furyAtLeast(6)],acts:[a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],8),
  // 第五技能致命值 16/16＝必定致命，傷害計算前即可預判。
  soul('王·天極九隕必定致命時記下致命旗標','self_attack',[{cond:[c('skill_slot',{index:4})],acts:[a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]}],9),
  // 實際致命旗標：供吸取翻倍分支使用（attack_hit 事件資料無 isCrit，以 blkLastCrit 判讀）。
  soul('攻擊打出致命一擊時記下致命旗標','attack_hit',[{cond:[c('player_state',{key:'blkLastCrit',equals:true})],acts:[a('flag_set',{key:'glCritHit',value:true,thisRound:true})]}],10),
  // NEEDS（2026-12-11）：鳴鑾之罰持有者受致命傷害的「當回合與下回合：回復降低 100%（歸零）、
  // 百分比傷害 +30%」。使用者已裁定「降低 100%」= 歸零。曾試以 attack_hit + heal_reduce_turns
  // + dmg_mod_turns 實作，但該 op 作用於 ctx.targetSide 在此事件下錯套持有者自身、破壞既有
  // 技能回復；需先用單獨隔離測試確認事件主體與作用域後再接，故暫不啟用，保留此 NEEDS。
  // 體力增傷：雙方當前體力每有最大體力的 1%，當回合技能傷害額外提升 2%。
  soul('自身使用攻擊技能時雙方在場精靈當前體力每有最大體力的1%則技能傷害額外提升2%','outgoing_attack',[
    act(a('hp_percent_sum',{basis:'current'}),a('boost',{mult:1,perLastAmount:0.02,kind:'攻擊'})),
  ],11),
  // 階乘（先手）：基礎增傷倍率逐層乘以當前狂怒之雷層數（結算倍率 n=m!）。
  soul('先手時技能傷害提升倍率逐層乘以狂怒之雷層數','outgoing_attack',factItems(m=>[
    a('damage_scale',{kind:'攻擊',mult:FACT[m-1]}),
  ]),12,[c('first')]),
  // 階乘（致命）：僅致命可預判時（剝離／16/16）乘入；先手已乘過的不重複。
  soul('致命時技能傷害提升倍率逐層乘以狂怒之雷層數','outgoing_attack',factItems(m=>[
    a('damage_scale',{kind:'攻擊',mult:FACT[m-1]}),
  ]),13,[c('player_state',{key:'glWillCrit',equals:true,thisRound:true}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true})]),
  // 吸取（先手觸發翻倍）：每次吸取對手最大體力 2%，翻倍 n 次（n=對方鳴鑾之罰層數）。
  soul('攻擊技能出手流程結束後吸取對手已損失體力百分比傷害；先手時每次吸取翻倍','self_after_use',drainItems(0.02),14,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true})]),
  soul('攻擊技能出手流程結束後吸取對手已損失體力百分比傷害；致命時每次吸取翻倍','self_after_use',drainItems(0.02),15,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glCritHit',equals:true,thisRound:true}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true})]),
  soul('攻擊技能出手流程結束後吸取對手已損失體力百分比傷害','self_after_use',drainItems(0.02),16,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true}),c('player_state',{key:'glCritHit',equals:true,thisRound:true,neg:true})]),
  // 消耗／獲得：造成攻擊傷害則消耗 1 層狂怒之雷為對手附加 1 層鳴鑾之罰；未造成則獲得 2 層。
  soul('攻擊造成傷害後消耗1層狂怒之雷為對手附加1層鳴鑾之罰','self_after_attack',[
    act(a('resource_mark_subtract',{id:'glFury',side:'self',scope:'elf',amount:1}),punishProgram()),
  ],17,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{op:'高於',v:0}),furyAtLeast(1),furyBelow(6)]),
  soul('攻擊未造成傷害後自身獲得2層狂怒之雷','self_after_use',[
    act(gainFury(2)),
  ],18,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{op:'不高於',v:0})]),
  // 6 層：不再消耗，仍為對手附加 1 層鳴鑾之罰（暫定解釋：「即可觸發所有效果」含附加）。
  soul('狂怒之雷達到6層時攻擊造成傷害後仍為對手附加1層鳴鑾之罰','self_after_attack',[
    act(punishProgram()),
  ],19,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{op:'高於',v:0}),furyAtLeast(6)]),
  soul('狂怒之雷達到6層時自身屬性變為電系','self_after_attack',[{cond:[furyAtLeast(6)],acts:[a('change_type',{side:'self',type:'電',permanentBattle:true})]}],20),
];
