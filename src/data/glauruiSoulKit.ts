import {authoredEntry as e,operation as a,actions as act,condition as c} from './authoredKitTools';
/** 暴亂·格勞瑞（3994）專屬特性「暴」；只用通用積木，引擎不含本精靈名稱。
 * 暫定解釋（2026-12-11，待 Milk 確認；見檔尾註）：
 * - 階乘：先手或致命時，體力增傷倍率再 ×m!（m=當前狂怒之雷層數，1,2,6,24,120,720）。
 *   致命須於傷害計算前已知才可乘入：剝離保證致命（雙系招）與 16/16 必致命（第五技能）
 *   以旗標預判；自然 1/16 致命於傷害計算時才擲出，魂印收不到 on_hit，無法事後補乘——列為降級。
 * - 「體力恢復效果減少至100%」暫解為減少 100%（歸零）。
 * - 回合開始的麻痺 gate：以 team_before_status（嘗試即派發）＋旗標跨回合記憶實作（2026-12-11 A 批 #1）；
 *   附加機率 0% 的嘗試因 status op 先擲機率而不派發，故不擋淨化——符合原文「或附加機率為0%」。
 *   已知侷限（2026-12-11 B 批已修）：若格勞瑞在回合開始時不在場，旗標不會被清除；改為登場時
 *   一併清除舊旗標（entrance 條款）。後備期間 team_before_status 不派發，旗標不可能在後備期間被新設，
 *   故登場清除不會誤清當回合的嘗試。
 * - 「非強化類」暫以「非附屬類」實作（狂暴／雷解皆為附屬類）。
 * - 6 層永久變電系：change_type permanentBattle=true（typeLockedForBattle），下場不還原且不可被剝離／再變化；印記下場保留。
 * - 吸取：次數＝雙方已損失體力百分比合計（repeat_body 上限 100，超過部分無法表達）。
 * - 吸取於攻擊技能出手流程結束後無條件觸發（文本未設傷害條件），含未命中亦然。
 * - 無視對手速度提升（2026-12-11 A 批 #5）：resource_query_rule 掛 battle_start，門檻為狂怒之雷 ≥1；
 *   已知偏差：規則掛在精靈身上，有雷時格勞瑞所有招式皆無視對手速度提升，不只斥空奔雷（測試鎖住）。
 *   另：若格勞瑞開場不在場（後備出發），battle_start 不執行，規則須待下次登場……實際上 battle_start
 *   亦不執行，故後備出發的格勞瑞在本場戰鬥中無此規則（待裁定是否補 self_skill 確保條款）。
 *   B 批評估（2026-12-11）：未修。self_skill 作魂印條目 trig 無派發前例（僅 timed 計時器用它），
 *   且出手順序於回合開始時決定、與 round_start 條款先後不明，確保條款裝上的時點未必趕得及當回合順序；
 *   需追引擎順序後再定寫法，不硬修。
 * - 7 倍重算（2026-12-11 A 批 #7）：亂雷狂怒設一次性旗標 glRecalc7；技能無效時由攻擊技能的
 *   self_invalid 條款以 recalculate_skill{powerMultiplier:7} 重算（哈莫範本）；命中但被護盾吃到 0 時
 *   由魂印 self_after_use 條款以 skill_formula_damage{powerMultiplier:7} 事後補傷害。傷害來源須為自身，
 *   故消耗／獲得狂怒之雷的 dmg_cmp 一律以 basis:'action_skill'（來源感知之行動內技能傷害紀錄）判定。
 * - 王·天極九隕逐層觸發（2026-12-11 B 批 #9(a)）：基礎罰規則已於受擊當下觸發 1 次，魂印 self_after_attack
 *   條款（order 22）再補 min(雷，罰)−1 次——快照雷層數減 1 為 repeat 次數，mark_count 動態守衛罰層數，
 *   金額以 snapshot_hit_damage 快照本次命中總傷害。致命來源以 glWillCrit＋event_crit 雙重判定；
 *   自然 1/16 致命於傷害計算時才知道，魂印收不到，故不觸發（天極九隕 16/16 不受影響）。
 * - 鳴鑾之罰體力 0 遞延（2026-12-11 B 批 #9(b)）：印記 damaged 規則中持有者體力為 0 時，
 *   以 snapshot_delay{trig:'round_start',kind:'dmg',amountFrom:'event'} 快照本次百分比傷害，
 *   下回合開始時對持有者造成等量百分比傷害；持有者不在場時計時器進精靈銀行保留到回場。
 *   「標記紀錄」＝玩家狀態鍵 blkSnapshotSerial＋一行日誌，不另造欄位。
 */
const soul=(text:string,trig:string,body:any[],order:number,cond:any[]=[])=>e(text,trig,body,order,'soulmark',true,cond);
export const GL_FURY={id:'glFury',name:'狂怒之雷',displayChar:'雷',unit:'道',description:'自身使用攻擊技能時依電／戰鬥克制剝離系別以保證致命；造成傷害後消耗1層為對手附加1層鳴鑾之罰，未造成傷害則獲得2層。下場保留，最多6層。達到6層時永久變為電系。',maxCount:6};
export const GL_PUNISH={id:'glPunish',name:'鳴鑾之罰',displayChar:'罰',unit:'層',description:'持有者的對手造成致命一擊傷害的攻擊結束時，自身消耗1層以受到本次攻擊所造成傷害值100%的百分比傷害；低於300則進入麻痺3回合。受到致死傷害的當回合與下回合，體力恢復效果減少100%，受到的百分比傷害提升30%。最高3層，下場保留。',maxCount:3};
/** 七倍重算武裝（#7）：亂雷狂怒附加的資源印記，1 次。下次攻擊技能未造成攻擊傷害時以 7 倍威力重新計算傷害，用完即清除。
 * 用印記而不用 player_state 旗標：player_state 在技能無效（on_invalid）時點讀不到（快照／作用域問題），
 * 而 mark_count 屬動態條件、即時讀取，在 on_invalid 與 self_after_use 兩處皆可讀。 */
export const GL_RECALC={id:'glRecalc7',name:'七倍重算',displayChar:'七',unit:'層',description:'亂雷狂怒附加：下次攻擊技能未造成攻擊傷害時以7倍威力重新計算傷害。',maxCount:1,persistsOffField:true};
const fury={...GL_FURY,side:'self',scope:'elf',persistsOffField:true};
const furyAtLeast=(n:number)=>c('mark_count',{side:'self',id:'glFury',op:'不小於',amount:n});
const furyBelow=(n:number)=>c('mark_count',{side:'self',id:'glFury',op:'低於',amount:n});
const punishAtLeast=(n:number)=>c('mark_count',{side:'opp',id:'glPunish',op:'不小於',amount:n});
const punishBelow=(n:number)=>c('mark_count',{side:'opp',id:'glPunish',op:'低於',amount:n});
const PUNISH_TEXT='鳴鑾之罰：持有者的對手造成致命一擊傷害的攻擊結束時，自身消耗1層以受到本次攻擊所造成傷害值100%的百分比傷害；此百分比傷害低於300則鳴鑾之罰令持有者進入麻痺3回合；自身受到致死傷害的當回合與下回合，體力恢復效果減少至100%，受到的百分比傷害提升30%；最高3層，下場保留';
const rule=(raw:string,trig:string,body:any[])=>({raw,trig,parsed:true,body});
export const punishProgram=()=>a('mark_program',{side:'opp',scope:'elf',mode:'add',count:1,maxCount:3,persistsOffField:true,id:'glPunish',name:'鳴鑾之罰',displayChar:'罰',unit:'層',description:PUNISH_TEXT,rules:[
  rule('持有者的對手造成致命一擊傷害的攻擊結束時，自身消耗1層以受到本次攻擊所造成傷害值100%的百分比傷害；低於300則進入麻痺3回合','damaged',[
    // B 批 #9(b)：持有者體力已為 0 時，百分比傷害不當回合結算，改以 snapshot_delay 快照數字、
    // timer 於下回合開始時對持有者造成等量百分比傷害；持有者不在場時計時器進精靈銀行保留到回場
    // （「標記紀錄」＝玩家狀態鍵 blkSnapshotSerial＋一行日誌，不另造欄位）。snapshot_delay 會把快照數
    // 寫進 st.lastAmount，故其後麻痺條件（低於 300）沿用同一數值判定。
    {cond:[c('event_crit'),c('hp_ratio',{side:'self',op:'不高於',ratio:0})],acts:[a('mark_consume_current',{amount:1,tallySide:'self',tallyKey:'glPunishSpent'}),a('snapshot_delay',{trig:'round_start',kind:'dmg',amountFrom:'event',ratio:1,label:'鳴鑾之罰遞延傷害'})]},
    {cond:[c('event_crit'),c('hp_ratio',{side:'self',op:'高於',ratio:0})],acts:[a('mark_consume_current',{amount:1,tallySide:'self',tallyKey:'glPunishSpent'}),a('dmg_of_event',{ratio:1,type:'百分比'})]},
    {cond:[c('event_crit'),c('last_amount',{op:'低於',amount:300})],acts:[a('status',{side:'self',status:'麻痺',turns:3})]},
  ]),
  // 「受到致死傷害的當回合與下回合，體力恢復效果減少至100%，受到的百分比傷害提升30%」
  // （2026-12-11 A 批 #4）：掛在印記程式的 fatal 時點。recovery_reduce_turns／dmg_mod_turns 皆有
  // side 參數（side:'self'＝持有者），不會錯套到格勞瑞自身（上次 heal_reduce_turns 的 bug 即因此而生）。
  // 注意：此二 op 不在印記規則同步動作白名單內，需合約放行（sequenceContract.ts inMark 清單），
  // 理由：兩者皆為持有者身上有界（turns:2）的回合計時器，期限由原文指定，非脫離印記的額外行動。
  rule('自身受到致死傷害的當回合與下回合，體力恢復效果減少至100%，受到的百分比傷害提升30%','fatal',[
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
const PEEL_TEXT='剝離系別以使當次攻擊必定打出致命一擊並附加狂暴／雷解';
/** 麻痺 gate 旗標：上回合任一方嘗試附加麻痺異常時由 team_before_status 條款設下，回合開始淨化時讀取，讀後清除。 */
const GL_PARA_FLAG='glParaAttempted';
const recalc7Ready=()=>c('mark_count',{side:'self',id:'glRecalc7',op:'不小於',amount:1});
export const GLAURUI_SOUL_KIT=[
  soul('戰鬥開始時自身獲得1道狂怒之雷；為對手附加1層鳴鑾之罰','battle_start',[...grantEntrance,
    // #5：有狂怒之雷時無視對手速度提升（對手速度能力提升視為 0）。規則掛在精靈身上，
    // 故有雷時格勞瑞所有招式皆適用，不只斥空奔雷（已知偏差，測試鎖住）。
    act(a('resource_query_rule',{id:'glFury',min:1,ignorePpLimit:false,selfDownAsUp:false,oppUpAsDown:false,ignoreOppUp:true})),
    act(a('flag_set',{key:'glEnterStart',value:true,thisRound:true}))],0),
  // 戰鬥開始即登場時只附加一次（同一時點）。
  // B 批 #1 邊角修復：回合開始時不在場（後備／陣亡）則 round_start 條款不執行，旗標不清，
  // 下次上場可能誤擋一次淨化；故登場時一併清除舊旗標。後備期間 team_before_status 不派發，
  // 旗標不可能在後備期間被新設，故登場清除不會誤清當回合的嘗試。
  soul('自身登場時獲得1道狂怒之雷；為對手附加1層鳴鑾之罰','entrance',[{cond:[c('player_state',{key:'glEnterStart',equals:true,thisRound:true,neg:true})],acts:grantEntrance[0].acts},
    {acts:[a('flag_set',{key:GL_PARA_FLAG,value:false})]}],1),
  soul('對手登場時自身獲得1道狂怒之雷；為對手附加1層鳴鑾之罰','bench',[{cond:[c('owner_on_field')],acts:grantEntrance[0].acts}],2),
  // 回合開始：麻痺 gate（#1）。上回合有嘗試附加麻痺異常時不淨化；無嘗試或附加機率為 0% 時淨化。
  soul('回合開始時解除自身非強化類異常狀態與能力下降狀態並消除對手的護盾、護罩效果','round_start',[
    act(a('cure_status',{side:'self',cls:'非附屬類'}),a('stat_clear',{side:'self',kind:'down'}),a('clear_shield',{side:'opp',kind:'both'})),
  ],3,[c('player_state',{key:GL_PARA_FLAG,equals:true,neg:true})]),
  soul('回合開始時清除上回合麻痺附加紀錄','round_start',[
    act(a('flag_set',{key:GL_PARA_FLAG,value:false})),
  ],4),
  soul('狂怒之雷達到6層時自身屬性變為電系','round_start',[{cond:[furyAtLeast(6)],acts:[a('change_type',{side:'self',type:'電',permanentBattle:true})]}],5),
  // #1 麻痺 gate：嘗試即派發（team_before_status，含被免疫擋下的嘗試；observer.includeBlocked 亦含來源受限的嘗試）。
  // 0% 機率的嘗試因 status op 先擲機率而不派發，故不設旗標、不擋淨化（原文「或附加機率為0%」）。
  ...[soul('上回合任一方嘗試附加麻痺異常時記下麻痺附加紀錄','team_before_status',[
    {cond:[c('event_status',{statuses:['麻痺']})],acts:[a('flag_set',{key:GL_PARA_FLAG,value:true})]},
  ],6)].map(e=>({...e,params:{clause:{...e.params.clause,observer:{includeBlocked:true,includeDead:true}}}})),
  // 先手旗標：供階乘致命分支與吸取翻倍分支去重（兩者皆為「先手或致命」，只觸發一次）。
  soul('使用攻擊技能時若為先手方記下先手旗標','self_attack',[{cond:[c('skill_kind',{kind:'攻擊'}),c('first')],acts:[a('flag_set',{key:'glFirstAttack',value:true,thisRound:true})]}],7),
  // 剝離：僅雙系攻擊技能（技能槽 0 斥空奔雷、3 王·塵螭流霆）；第五技能為純電系不適用。
  soul('使用攻擊技能時電系克制不低於戰鬥系則剝離戰鬥系以必定致命並附加3回合狂暴','self_attack',[
    {cond:[c('skill_slot',{index:0}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'不小於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'電'}),a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:0}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'低於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'戰鬥'}),a('crit_now',{}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],8),
  soul('使用攻擊技能時電系克制不低於戰鬥系則剝離戰鬥系以必定致命並附加3回合狂暴','self_attack',[
    {cond:[c('skill_slot',{index:3}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'不小於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'電'}),a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:3}),furyAtLeast(1),furyBelow(6),c('type_matchup_cmp',{typeA:'電',typeB:'戰鬥',op:'低於'})],acts:[a('attack_type_view_uses',{uses:1,attackType:'戰鬥'}),a('crit_now',{}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],9),
  soul('狂怒之雷達到6層時使用攻擊技能必定致命並附加狂暴與雷解','self_attack',[
    {cond:[c('skill_slot',{index:0}),furyAtLeast(6)],acts:[a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
    {cond:[c('skill_slot',{index:3}),furyAtLeast(6)],acts:[a('crit_now',{}),a('status',{side:'self',status:'狂暴',turns:3}),a('status',{side:'self',status:'雷解',turns:3}),a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]},
  ],10),
  // 第五技能致命值 16/16＝必定致命，傷害計算前即可預判。
  soul('王·天極九隕必定致命時記下致命旗標','self_attack',[{cond:[c('skill_slot',{index:4})],acts:[a('flag_set',{key:'glWillCrit',value:true,thisRound:true})]}],11),
  // 實際致命旗標：供吸取翻倍分支使用（attack_hit 事件資料無 isCrit，以 blkLastCrit 判讀）。
  soul('攻擊打出致命一擊時記下致命旗標','attack_hit',[{cond:[c('player_state',{key:'blkLastCrit',equals:true})],acts:[a('flag_set',{key:'glCritHit',value:true,thisRound:true})]}],12),
  // 體力增傷：雙方當前體力每有最大體力的 1%，當回合技能傷害額外提升 2%。
  soul('自身使用攻擊技能時雙方在場精靈當前體力每有最大體力的1%則技能傷害額外提升2%','outgoing_attack',[
    act(a('hp_percent_sum',{basis:'current'}),a('boost',{mult:1,perLastAmount:0.02,kind:'攻擊'})),
  ],13),
  // 階乘（先手）：基礎增傷倍率逐層乘以當前狂怒之雷層數（結算倍率 n=m!）。
  soul('先手時技能傷害提升倍率逐層乘以狂怒之雷層數','outgoing_attack',factItems(m=>[
    a('damage_scale',{kind:'攻擊',mult:FACT[m-1]}),
  ]),14,[c('first')]),
  // 階乘（致命）：僅致命可預判時（剝離／16/16）乘入；先手已乘過的不重複。
  soul('致命時技能傷害提升倍率逐層乘以狂怒之雷層數','outgoing_attack',factItems(m=>[
    a('damage_scale',{kind:'攻擊',mult:FACT[m-1]}),
  ]),15,[c('player_state',{key:'glWillCrit',equals:true,thisRound:true}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true})]),
  // 吸取（先手觸發翻倍）：每次吸取對手最大體力 2%，翻倍 n 次（n=對方鳴鑾之罰層數）。
  soul('攻擊技能出手流程結束後吸取對手已損失體力百分比傷害；先手時每次吸取翻倍','self_after_use',drainItems(0.02),16,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true})]),
  soul('攻擊技能出手流程結束後吸取對手已損失體力百分比傷害；致命時每次吸取翻倍','self_after_use',drainItems(0.02),17,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glCritHit',equals:true,thisRound:true}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true})]),
  soul('攻擊技能出手流程結束後吸取對手已損失體力百分比傷害','self_after_use',drainItems(0.02),18,
    [c('skill_kind',{kind:'攻擊'}),c('player_state',{key:'glFirstAttack',equals:true,thisRound:true,neg:true}),c('player_state',{key:'glCritHit',equals:true,thisRound:true,neg:true})]),
  // #7 七倍補傷害：下次攻擊技能命中但未造成攻擊傷害（護盾／抵擋吃到 0）時，以 7 倍威力補一次正式公式傷害。
  // 須在消耗／獲得狂怒之雷（23/24/25）之前執行，使補傷害計入本次行動的自身技能傷害紀錄。
  soul('下次攻擊技能未造成攻擊傷害時以7倍威力重新計算傷害','self_after_use',[
    {cond:[c('skill_kind',{kind:'攻擊'}),recalc7Ready(),punishAtLeast(1),c('dmg_cmp',{basis:'action_skill',op:'不高於',v:0})],acts:[a('skill_formula_damage',{powerMultiplier:7})]},
    {cond:[c('skill_kind',{kind:'攻擊'})],acts:[a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
  ],19),
  // #7 旗標消耗：下次攻擊技能已使用且造成攻擊傷害時，旗標用完。
  soul('下次攻擊技能造成攻擊傷害時七倍旗標用完','self_after_use',[
    {cond:[c('skill_kind',{kind:'攻擊'}),recalc7Ready(),c('dmg_cmp',{basis:'action_skill',op:'高於',v:0})],acts:[a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
  ],20),
  // #7 旗標消耗：下次攻擊技能已使用但對手已無鳴鑾之罰時，旗標用完（不觸發 7 倍）。
  soul('下次攻擊技能使用時對手已無鳴鑾之罰則七倍旗標用完','self_after_use',[
    {cond:[c('skill_kind',{kind:'攻擊'}),recalc7Ready(),punishBelow(1)],acts:[a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
  ],21),
  // #9(a) 逐層觸發：致命一擊來源含狂怒之雷時，每 1 層狂怒之雷觸發 1 次鳴鑾之罰。
  // 基礎罰規則（印記 damaged）已於受擊當下觸發 1 次，故此處只需補「總次數 min(雷，罰) − 1」次：
  // 快照雷層數減 1（snapshot_mark_count minus:1）為 repeat 次數，每輪以 mark_count 動態守衛「罰還剩至少 1 層」
  // （mark_count 屬動態條件，每輪即時重算，消耗後即擋住多餘輪次），金額以 snapshot_hit_damage 快照本次命中總傷害。
  // 致命來源以魂印 glWillCrit 旗標判定（剝離致命／16/16 皆設）；自然 1/16 致命於傷害計算時才
  // 知道，魂印收不到，故不觸發——天極九隕本身 16/16 不受影響（殘差）。
  // 註：不另加 event_crit——after_action 事件資料未帶 isCrit，加入會使本條款永不觸發。
  // 麻痺句以 chain:'success' 接在消耗句之後：守衛失敗時 elseActs 的 noop 使 st.last 為 false，麻痺句即跳過，
  // 避免上一輪的 lastAmount 殘值造成重複麻痺。
  // 須在消耗／獲得狂怒之雷（23/24/25）之前執行：雷層數與罰層數皆以致命當下為準。
  soul('打出致命一擊後且對手擁有鳴鑾之罰，若本次致命一擊來源中包含狂怒之雷中的效果，則每有一個狂怒之雷觸發1次對手鳴鑾之罰的效果','self_after_attack',[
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
  // 消耗／獲得：造成攻擊傷害則消耗 1 層狂怒之雷為對手附加 1 層鳴鑾之罰；未造成則獲得 2 層。
  // dmg_cmp 一律以 basis:'action_skill' 判定（來源感知：僅計入自身造成的技能傷害；他方來源不算），
  // 使 7 倍補傷害（19）計入本次攻擊的傷害判定。
  soul('攻擊造成傷害後消耗1層狂怒之雷為對手附加1層鳴鑾之罰','self_after_attack',[
    act(a('resource_mark_subtract',{id:'glFury',side:'self',scope:'elf',amount:1}),punishProgram()),
  ],23,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{basis:'action_skill',op:'高於',v:0}),furyAtLeast(1),furyBelow(6)]),
  soul('攻擊未造成傷害後自身獲得2層狂怒之雷','self_after_use',[
    act(gainFury(2)),
  ],24,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{basis:'action_skill',op:'不高於',v:0})]),
  // 6 層：不再消耗，仍為對手附加 1 層鳴鑾之罰（暫定解釋：「即可觸發所有效果」含附加）。
  soul('狂怒之雷達到6層時攻擊造成傷害後仍為對手附加1層鳴鑾之罰','self_after_attack',[
    act(punishProgram()),
  ],25,[c('skill_kind',{kind:'攻擊'}),c('dmg_cmp',{basis:'action_skill',op:'高於',v:0}),furyAtLeast(6)]),
  soul('狂怒之雷達到6層時自身屬性變為電系','self_after_attack',[{cond:[furyAtLeast(6)],acts:[a('change_type',{side:'self',type:'電',permanentBattle:true})]}],26),
];
