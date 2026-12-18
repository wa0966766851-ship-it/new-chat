import type {Elf,Skill} from '../types';
import {MONIKA_SOUL_TEXT, MONIKA_SKILL_TEXT} from './monikaText';
import {MONIKA_SOUL_KIT, MONIKA_SKILL_KITS} from './monikaKits';
/**
 * 聖光·莫妮卡（5062；官方 pet 3711；2026-12-07 使用者提供 elf_source_files/elf_files/聖光·莫妮卡.txt）。
 *
 * 屬性、種族值、魂印與技能文字全部依原文逐字保留（descriptionPolicy:'verbatim'）：
 * - 種族值採原文 790（官方 SeerAPI total 730 不採用；原文為準）：
 *   攻擊80 特攻165 防禦118 特防118 速度134 體力175。
 * - 魂印從「每次出戰時:」到「下場後保留」整段（含自然祝福、瓊華之庇定義）一字不改。
 * - 技能描述只放效果原文；原文的屬性列（屬性／威力／PP／命中率）是技能欄位，數值進 pp/power/accuracy，
 *   不寫進描述（verbatim 模式不會自動剝除，所以建檔時就不放進去）。
 *
 * 實裝方式：魂印與五招都是 effectMode:'kit'，積木定義在 `monikaKits.ts`（文字與這裡共用
 * `monikaText.ts`）。原文有、現行積木沒有等價語意的句子**不做近似**：效果留在 description，
 * 並登記在 `MONIKA_NEEDS_NEW_BLOCKS`，因此畫面上仍是完整原文。
 *
 * 外觀四款（body/head 皆用 SeerAPI pet_skin 的 resource id）：
 *   原皮 3711、莫妮卡 1400819、云端少女·莫妮卡 1400286、燕归青野·莫妮卡 1400813。
 * 這四款都沒有官方動作素材（petAnimationAssets／spinePetAssets 無對應條目），因此只登記立繪。
 */
export const MONIKA_ID = '5062', MONIKA_NAME = '聖光·莫妮卡';
export {MONIKA_SOUL_TEXT, MONIKA_SKILL_TEXT};
// [名稱, 屬性, 分類, 威力, PP, 先制, 命中, 必中, 第五技能]
// 依專案規範「4 招普通 + 第五技能放 skills[4]」（battle/skillSlot.ts 的 fifthSkillSlot 以此判定）；
// 原文雖把第五技能列在最前，這裡只調整格位，四招普通技能維持原文相對順序。
const DEFS:[string,string,Skill['category'],number,number,number,number,boolean,boolean][]=[
  ['王·鸞歌餘音','自然','特殊',150,5,0,95,true,false],
  ['繁囂此寂','無屬性','屬性',0,5,0,100,true,false],
  ['萬籟俱寂','聖靈.自然','特殊',85,20,3,100,true,false],
  ['萬靈恩澤','無屬性','屬性',0,5,0,100,true,false],
  ['王·夢中桃花鄉','聖靈.自然','特殊',160,0,0,95,true,true],
];
const make=([name,type,category,power,pp,priority,accuracy,sure,fifth]:typeof DEFS[number]):Skill=>({name,type,category,power,pp,currentPp:pp,maxPp:pp,priority,accuracy,isSureHit:sure,isFifthSkill:fifth,
  effectMode:'kit',effectType:'none',effectDetail:'',descriptionPolicy:'verbatim',description:MONIKA_SKILL_TEXT[name],
  kit:MONIKA_SKILL_KITS[name]} as Skill);
const SKILLS:Skill[]=DEFS.map(make);
// 「攻擊時造成的傷害不會出現微弱」是技能固有特權（比照薇爾詩「無視技能傷害限制效果」判例），
// 其餘行由 verbatimDescriptionLines 依「必中／先制+N」自動判固有、其他判附加；原文一字不動。
// 第五技能在 skills[4]。
SKILLS[4].descriptionRoleRanges=[{startLine:2,endLine:2,role:'innate'}];
export const MONIKA_SKILL_NAMES=DEFS.map(d=>d[0]);
export const MONIKA_SEED={id:MONIKA_ID,seerId:3711,name:MONIKA_NAME,type:'聖靈.自然',level:100,gender:'雌性',
  path:'/seer/body/3711.png',skinId:'monika-original',
  baseStats:{hp:175,atk:80,def:118,spatk:165,spdef:118,speed:134},
  // 「>自身擁有自然祝福時 / 選擇使用技能不受PP值限制」：條件式豁免，必須持有自然祝福（≥1層）才生效。
  // 照 huoguang.ts 的種子層 resourceQueryRules 寫法（resourceQueryRules 只按持有者自己的印記授權）。
  resourceQueryRules:[{id:'monika_blessing',min:1,ignorePpLimit:true}],
  skills:SKILLS.map(s=>structuredClone(s)),skillPool:SKILLS.map(s=>structuredClone(s)),
  soulMark:{name:'妮',badgeChar:'妮',effectMode:'kit',effectType:'none',effectValue:0,
    descriptionPolicy:'verbatim',description:MONIKA_SOUL_TEXT,kit:MONIKA_SOUL_KIT},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
