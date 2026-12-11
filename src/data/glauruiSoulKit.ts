import {authoredEntry as e,operation as a,actions as act,condition as c} from './authoredKitTools';
import {GL_SOUL_TEXT as T} from './glauruiClauseText';
/** 暴亂·格勞瑞（3994）專屬特性「暴」。
 *
 * 文字來源：本檔所有 raw／customText 都由 ./glauruiClauseText 從 docs/sources/3994-glaurui.txt
 * 逐字切出（2026-12-11 使用者要求：不得翻譯、濃縮或改寫，否則多次移交後詞條會漂移）。
 * 稽核：node --import tsx tools/audit_glaurui_verbatim.ts；未逐字且未列白者測試失敗。
 *
 * 以下只記「實作用的理解」，不改寫原文：
 * - 階乘：先手或致命時，體力增傷倍率再 ×m!（m=當前狂怒之雷層數，1,2,6,24,120,720）。
 *   致命須於傷害計算前已知才可乘入：剝離保證致命（雙系招）與 16/16 必致命（第五技能）以旗標預判；
 *   自然 1/16 致命於傷害計算時才擲出，魂印收不到 on_hit，無法事後補乘——列為降級（見現行工作清單）。
 * - 「體力恢復效果減少至100%」依使用者 2026-12-11 裁定＝減少 100%（歸零）。
 * - 麻痺 gate：以 team_before_status（嘗試即派發）＋旗標跨回合記憶；附加機率 0% 的嘗試因 status op
 *   先擲機率而不派發，故不擋淨化——符合原文「或附加機率為0%」。登場時清除過期旗標。
 * - 六層：change_type{permanentBattle:true,affectSkills:true} 同時鎖本體與全部技能系別（typeLockedForBattle
 *   ＋skillTypeLockedForBattle），下場保留、不可再被 peel_types／change_type 變更；新戰鬥由
 *   resetElfStateForBattle 還原。原文「狂怒之雷不再需要被消耗」以六層後不再消耗（仍附加）表達。
 * - 吸取次數＝雙方已損失體力百分比合計（repeat_body 上限 100，超過部分無法表達）。
 * - 七倍：亂雷狂怒設一次性印記 glRecalc7；技能無效由 self_invalid 以 recalculate_skill{powerMultiplier:7}
 *   重算（哈莫範本）；命中但被護盾吃到 0 由魂印 self_after_use 以 skill_formula_damage 事後補傷害。
 *   傷害來源一律以 basis:'action_skill' 判定（只算自身打出的技能傷害）。
 * - 天極九隕逐層：基礎罰規則於受擊當下觸發 1 次，魂印 self_after_attack 再補 min(雷,罰)−1 次。
 * - 鳴鑾之罰體力 0 遞延：snapshot_delay{trig:'round_start',amountFrom:'event'}；遞延量依使用者
 *   2026-12-11 裁定保留「事件傷害」，不改計算主傷。持有者不在場時計時器進精靈銀行保留到回場。
 */
const soul=(text:string,trig:string,body:any[],order:number,cond:any[]=[])=>e(text,trig,body,order,'soulmark',true,cond);
export const GL_FURY={id:'glFury',name:'狂怒之雷',displayChar:'雷',unit:'道',description:T.furyFull, maxCount:6};
export const GL_PUNISH={id:'glPunish',name:'鳴鑾之罰',displayChar:'罰',unit:'層',description:T.punishDamaged, maxCount:3};
/** 七倍重算武裝（#7）：亂雷狂怒附加的資源印記，1 次。用完即清除。
 * 用印記而不用 player_state 旗標：player_state 在技能無效（on_invalid）時點讀不到，
 * 而 mark_count 屬動態條件、即時讀取，在 on_invalid 與 self_after_use 兩處皆可讀。 */
export const GL_RECALC={id:'glRecalc7',name:'七倍重算',displayChar:'七',unit:'層',description:T.seven, maxCount:1,persistsOffField:true};
const fury={...GL_FURY,side:'self',scope:'elf',persistsOffField:true};
const furyAtLeast=(n:number)=>c('mark_count',{side:'self',id:'glFury',op:'不小於',amount:n});
const furyBelow=(n:number)=>c('mark_count',{side:'self',id:'glFury',op:'低於',amount:n});
const punishAtLeast=(n:number)=>c('mark_count',{side:'opp',id:'glPunish',op:'不小於',amount:n});
const punishBelow=(n:number)=>c('mark_count',{side:'opp',id:'glPunish',op:'低於',amount:n});
const rule=(raw:string,trig:string,body:any[])=>({raw,trig,parsed:true,body});
export const punishProgram=()=>a('mark_program',{side:'opp',scope:'elf',mode:'add',count:1,maxCount:3,persistsOffField:true,id:'glPunish',name:'鳴鑾之罰',displayChar:'罰',unit:'層',description:T.punishDamaged,rules:[
  rule(T.punishDamaged,'damaged',[
    // 持有者體力已為 0：百分比傷害不當回合結算，改以 snapshot_delay 快照數字、下回合開始時對持有者
    // 造成等量百分比傷害；持有者不在場時計時器進精靈銀行保留到回場（原文第 177 行）。
    // snapshot_delay 會把快照數寫進 st.lastAmount，故其後麻痺條件（低於 300）沿用同一數值判定。
    {cond:[c('event_crit'),c('hp_ratio',{side:'self',op:'不高於',ratio:0})],acts:[a('mark_consume_current',{amount:1,tallySide:'self',tallyKey:'glPunishSpent'}),a('snapshot_delay',{trig:'round_start',kind:'dmg',amountFrom:'event',ratio:1,label:'鳴鑾之罰遞延傷害'})]},
    {cond:[c('event_crit'),c('hp_ratio',{side:'self',op:'高於',ratio:0})],acts:[a('mark_consume_current',{amount:1,tallySide:'self',tallyKey:'glPunishSpent'}),a('dmg_of_event',{ratio:1,type:'百分比'})]},
    {cond:[c('event_crit'),c('last_amount',{op:'低於',amount:300})],acts:[a('status',{side:'self',status:'麻痺',turns:3})]},
  ]),
  // 原文 68–72：致死當回合與下回合，回復效果減少至 100%、受到的百分比傷害 +30%。
  // 掛在印記程式的 fatal 時點；recovery_reduce_turns／dmg_mod_turns 皆有 side 參數（side:'self'＝持有者），
  // 不會錯套到格勞瑞自身（上次 heal_reduce_turns 的 bug 即因此而生）。
  // 兩者皆為持有者身上有界（turns:2）的回合計時器，期限由原文指定，非脫離印記的額外行動，
  // 故經合約放行（sequenceContract.ts inMark 清單）。
  rule(T.punishFatal,'fatal',[
    {acts:[a('recovery_reduce_turns',{side:'self',ratio:1,turns:2,includePotions:false}),a('dmg_mod_turns',{side:'self',dir:'taken',kind:'百分比',boost:0.3,turns:2})]},
  ]),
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
/** 麻痺 gate 旗標：上回合任一方嘗試附加麻痺異常時由 team_before_status 條款設下，回合開始淨化時讀取，讀後清除。 */
const GL_PARA_FLAG='glParaAttempted';
const recalc7Ready=()=>c('mark_count',{side:'self',id:'glRecalc7',op:'不小於',amount:1});
export const GLAURUI_SOUL_KIT=[
  soul(T.entrance,'battle_start',[...grantEntrance,
    act(a('flag_set',{key:'glEnterStart',value:true,thisRound:true}))],0),
  // 原文 19「場上任一方登場時」：格勞瑞自己登場與對手登場各對應一個事件，文字同一句原文。
  // 戰鬥開始即登場時只附加一次（同一時點）。回合開始時不在場（後備／陣亡）則 round_start 條款不執行、
  // 旗標不清，故登場時一併清除舊旗標；後備期間 team_before_status 不派發，不會誤清當回合的嘗試。
  soul(T.entrance,'entrance',[{cond:[c('player_state',{key:'glEnterStart',equals:true,thisRound:true,neg:true})],acts:grantEntrance[0].acts},
    {acts:[a('flag_set',{key:GL_PARA_FLAG,value:false})]}],1),
  soul(T.entrance,'bench',[{cond:[c('owner_on_field')],acts:grantEntrance[0].acts}],2),
  // 原文 23–25：回合開始的麻痺 gate。上回合有嘗試附加麻痺異常時不淨化；無嘗試或附加機率為 0% 時淨化。
  soul(T.roundStart,'round_start',[
    act(a('cure_status',{side:'self',cls:'非附屬類'}),a('stat_clear',{side:'self',kind:'down'}),a('clear_shield',{side:'opp',kind:'both'})),
  ],3,[c('player_state',{key:GL_PARA_FLAG,equals:true,neg:true})]),
  // 麻痺 gate 的紀錄清除（實作用的中間旗標，沒有獨立原文句）：回合開始讀取後清除。
  soul(T.roundStart,'round_start',[
    act(a('flag_set',{key:GL_PARA_FLAG,value:false})),
  ],4),
  soul(T.sixLayerType,'round_start',[{cond:[furyAtLeast(6)],acts:[a('change_type',{side:'self',type:'電',permanentBattle:true,affectSkills:true})]}],5),
  // 麻痺 gate：嘗試即派發（team_before_status，含被免疫擋下的嘗試；observer.includeBlocked 亦含來源受限的嘗試）。
  // 0% 機率的嘗試因 status op 先擲機率而不派發，故不設旗標、不擋淨化（原文「或附加機率為0%」）。
  ...[soul(T.roundStart,'team_before_status',[
    {cond:[c('event_status',{statuses:['麻痺']})],acts:[a('flag_set',{key:GL_PARA_FLAG,value:true})]},
  ],6)].map(e=>({...e,params:{clause:{...e.params.clause,observer:{includeBlocked:true,includeDead:true}}}})),
  // 先手旗標：供階乘致命分支與吸取翻倍分支去重（兩者皆為「先手或致命」，只觸發一次）。
  soul(T.factorFirst,'self_attack',[{cond:[c('skill_kind',{kind:'攻擊'}),c('first')],acts:[a('flag_set',{key:'glFirstAttack',value:true,thisRound:true})]}],7),
  // 剝離：僅雙系攻擊技能（技能槽 0 斥空奔雷、3 王·塵螭流霆）；第五技能為純電系不適用。
  soul(T.peelThunder,'self_attack',[
    {cond:[c('skill_slot',{index:0}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'不小於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'電'}),a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:0}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'低於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'戰鬥'}),a('crit_now',{}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],8),
  soul(T.peelFight,'self_attack',[
    {cond:[c('skill_slot',{index:3}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'不小於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'電'}),a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:3}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'低於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'戰鬥'}),a('crit_now',{}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],9),
  // 原文 58「達到6層時…狂怒之雷不再需要被消耗…即可觸發所有效果」：六層後仍必定致命並附加狂暴與雷解，
  // 且不再消耗（不設 furyBelow(6) 以外的消耗路徑）。
  soul(T.sixLayerAll,'self_attack',[
    {cond:[c('skill_slot',{index:0}),furyAtLeast(6)],acts:[a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:3}),furyAtLeast(6)],acts:[a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],10),
  // 第五技能致命值 16/16＝必定致命，傷害計算前即可預判。
  soul(T.sevenLine,'self_attack',[{cond:[c('skill_slot',{index:4})],acts:[a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]}],11),
  // 實際致命旗標：供吸取翻倍分支使用（attack_hit 事件資料無 isCrit，以 blkLastCrit 判讀）。
  soul(T.factorCrit,'attack_hit',[{cond:[c('player_state',{key:'blkLastCrit',equals:true})],acts:[a('flag_set',{key:'glCritHit',value:true,thisRound:true})]}],12),
  // 原文 27–29：雙方在場精靈當前體力每有最大體力的 1%，當回合技能傷害額外提升 2%。
  soul(T.damageBoost,'outgoing_attack',[
    act(a('hp_percent_sum',{basis:'current'}),a('boost',{mult:1,perLastAmount:0.02,kind:'攻擊'})),
  ],13),
  // 原文 30–31：先手時，上述增傷的基礎倍率逐層乘以當前狂怒之雷層數（結算倍率 n=m!）。
  soul(T.factor,'outgoing_attack',factItems(m=>[
    a('damage_scale',{kind:'攻擊',mult:FACT[m-1]}),
  ]),14,[c('first')]),
  // 致命時同樣乘入；先手已乘過的不重複。
  soul(T.factor,'outgoing_attack',factItems(m=>[
    a('damage_scale',{kind:'攻擊',mult:FACT[m-1]}),
  ]),15,[c('player_state',{key:'glWillCrit',equals:true,thisRound:true}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true})]),
  // 原文 34–37：吸取（先手觸發翻倍）：每次吸取對手最大體力 2%，翻倍 n 次（n=對方鳴鑾之罰層數）。
  soul(T.drain,'self_after_use',drainItems(0.02),16,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true})]),
  soul(T.drain,'self_after_use',drainItems(0.02),17,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glCritHit',equals:true,thisRound:true}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true})]),
  soul(T.drainBase,'self_after_use',drainItems(0.02),18,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true}),c('player_state',{key:'glCritHit',equals:true,thisRound:true,neg:true})]),
  // 原文 108：下次攻擊技能命中但未造成攻擊傷害（護盾／抵擋吃到 0）時，以 7 倍威力補一次正式公式傷害。
  // 須在消耗／獲得狂怒之雷之前執行，使補傷害計入本次行動的自身技能傷害紀錄。
  soul(T.sevenLine,'self_after_use',[
    {cond:[c('skill_kind',{kind:'攻擊'}),recalc7Ready(),punishAtLeast(1),c('dmg_cmp',{basis:'action_skill',op:'不高於',v:0})],acts:[a('skill_formula_damage',{powerMultiplier:7})]},
    {cond:[c('skill_kind',{kind:'攻擊'})],acts:[a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
  ],19),
  // 原文 108：下次攻擊技能已使用且造成攻擊傷害時，旗標用完。
  soul(T.sevenLine,'self_after_use',[
    {cond:[c('skill_kind',{kind:'攻擊'}),recalc7Ready(),c('dmg_cmp',{basis:'action_skill',op:'高於',v:0})],acts:[a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
  ],20),
  // 原文 108：下次攻擊技能已使用但對手已無鳴鑾之罰時，旗標用完（不觸發 7 倍）。
  soul(T.sevenLine,'self_after_use',[
    {cond:[c('skill_kind',{kind:'攻擊'}),recalc7Ready(),punishBelow(1)],acts:[a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
  ],21),
  // 原文 171–175：逐層觸發。基礎罰規則（印記 damaged）已於受擊當下觸發 1 次，故此處只補「總次數 min(雷,罰) − 1」次。
  // 快照雷層數減 1（snapshot_mark_count minus:1）為 repeat 次數，每輪以 mark_count 動態守衛「罰還剩至少 1 層」，
  // 金額以 snapshot_hit_damage 快照本次命中總傷害。致命來源以 glWillCrit 旗標判定（剝離致命／16/16 皆設）；
  // 自然 1/16 致命於傷害計算時才知道，魂印收不到，故不觸發——天極九隕本身 16/16 不受影響（殘差）。
  // 麻痺句以 chain:'success' 接在消耗句之後：守衛失敗時 elseActs 的 noop 使 st.last 為 false，麻痺句即跳過。
  // 須在消耗／獲得狂怒之雷之前執行：雷層數與罰層數皆以致命當下為準。
  soul(T.perLayer,'self_after_attack',[
    {acts:[
      a('snapshot_mark_count',{key:'glFuryCount',side:'self',id:'glFury',minus:1}),
      a('snapshot_hit_damage',{key:'glCritDamage'}),
    ]},
    {acts:[a('repeat_body',{from:'counter',key:'glFuryCount',cap:6,body:[
      {cond:[punishAtLeast(1)],acts:[
        a('resource_mark_subtract',{id:'glPunish',side:'opp',scope:'elf',amount:1}),
        a('dmg_from_state',{key:'glCritDamage',ratio:1,type:'百分比',side:'opp'}),
      ],elseActs:[a('noop',{})]},
      {chain:'success',cond:[c('last_amount',{op:'低於',amount:300})],acts:[a('status',{side:'opp',status:'麻痺',turns:3})]},
    ]})]},
  ],22,[c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glWillCrit',equals:true,thisRound:true}),punishAtLeast(1)]),
  // 原文 52–54：造成攻擊傷害則消耗 1 層狂怒之雷為對手附加 1 層鳴鑾之罰。
  // dmg_cmp 一律以 basis:'action_skill' 判定（來源感知：僅計入自身造成的技能傷害；他方來源不算），
  // 使 7 倍補傷害（19）計入本次攻擊的傷害判定。
  soul(T.consumeLine,'self_after_attack',[
    act(a('resource_mark_subtract',{id:'glFury',side:'self',scope:'elf',amount:1}),punishProgram()),
  ],23,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{basis:'action_skill',op:'高於',v:0}),furyAtLeast(1),furyBelow(6)]),
  // 原文 55–56：未造成攻擊傷害則獲得 2 層狂怒之雷。
  soul(T.gainLine,'self_after_use',[
    act(gainFury(2)),
  ],24,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{basis:'action_skill',op:'不高於',v:0})]),
  // 原文 58：六層後不再消耗，仍為對手附加 1 層鳴鑾之罰（「即可觸發所有效果」含附加）。
  soul(T.sixLayerAll,'self_after_attack',[
    act(punishProgram()),
  ],25,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{basis:'action_skill',op:'高於',v:0}),furyAtLeast(6)]),
  soul(T.sixLayerType,'self_after_attack',[{cond:[furyAtLeast(6)],acts:[a('change_type',{side:'self',type:'電',permanentBattle:true,affectSkills:true})]}],26),
];

