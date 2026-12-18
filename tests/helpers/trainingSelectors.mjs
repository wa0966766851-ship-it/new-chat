/** 外觀選項有明確ID；分類按鈕也有aria-pressed，不能以該屬性冒充選項。 */
export function inscriptionChoiceSelector(id){
 if(!/^\d+$/.test(String(id)))throw Error('刻印外觀ID必須為數字');
 return `[aria-label="刻印皮膚"] [data-inscription-id="${id}"]`;
}
