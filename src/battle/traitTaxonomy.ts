/**
 * 特性／特質五類的唯一來源（2026-12-03）。
 *
 * 分類一律依「資料欄位」，絕不靠名稱長短、關鍵字或描述內容推定：
 * 只有魂印（soulMark）用一字徽章；其他四類一律完整名稱。
 * sourceField 是實際判定用的欄位路徑，直接顯示在 UI 與稽核輸出，
 * 避免再出現「alienTraits.generalTrait 看起來像特質、其實是通用特性」這類混淆。
 */
export const TRAIT_CATEGORIES={
 exclusive_ability:{
  label:'專屬特性',color:'text-purple-200 border-purple-500/40 bg-purple-950/40',
  description:'精靈本身的魂印；只有這一類以單字代表。',
  sourceField:'soulMark',
  example:'海瑟薇「薇」、趙雲「膽」',
 },
 general_ability:{
  label:'通用特性',color:'text-blue-200 border-blue-500/40 bg-blue-950/40',
  description:'例如亂舞、瞬殺、會心；可配置，名稱完整保留。',
  sourceField:'trait、alienTraits.generalTrait',
  sourceNote:'generalTrait 是歷史欄位名，實際歸通用特性',
  example:'亂舞、會心、瞬殺',
 },
 general_trait:{
  label:'通用特質',color:'text-cyan-200 border-cyan-500/40 bg-cyan-950/40',
  description:'異能精靈使用的通用特質，例如重傷、絕命；名稱完整保留。',
  sourceField:'alienTraits.alienTrait',
  sourceNote:'alienTrait 才是異能通用特質，與 generalTrait 不同',
  example:'重傷、絕命',
 },
 exclusive_trait:{
  label:'專屬特質',color:'text-amber-200 border-amber-500/40 bg-amber-950/40',
  description:'例如無序星魂使徒、神明；可有多項，名稱完整保留。',
  sourceField:'alienTraits.exclusiveTrait、alienTraits.exclusiveTraits[]',
  example:'無序星魂使徒、神明',
 },
 gen2_trait:{
  label:'二代特質',color:'text-rose-200 border-rose-500/40 bg-rose-950/40',
  description:'例如無我／戰士、電氣纏繞；名稱完整保留。',
  sourceField:'alienTraits.gen2Trait',
  example:'無我／戰士、電氣纏繞',
 },
} as const;
export type TraitCategoryId=keyof typeof TRAIT_CATEGORIES;
export const TRAIT_CATEGORY_ORDER:TraitCategoryId[]=['exclusive_ability','general_ability','general_trait','exclusive_trait','gen2_trait'];

/** 一句話記法：直接顯示在 UI 與文件，避免只靠長短猜分類。 */
export const TRAIT_TAXONOMY_MNEMONIC='只有魂印（專屬特性）用單字；通用特性、通用特質、專屬特質、二代特質一律全名。看欄位不看字數：generalTrait＝通用特性，alienTrait＝通用特質。';

/** 分類的中文標籤（找不到分類時原樣回傳，不猜）。 */
export const traitCategoryLabel=(id?:string):string=>(id&&(TRAIT_CATEGORIES as any)[id]?.label)||id||'';
