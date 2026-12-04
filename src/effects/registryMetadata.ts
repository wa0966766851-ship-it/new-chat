/** 由真實註冊表產生的唯讀能力索引；編輯／稽核畫面只查存在性，不載入或執行 handler。 */
import metadata from '../data/effectRegistryMetadata.json';
import {setLegacyHandlerAvailability} from '../blocks/ops/legacyHandler';
const skills=new Set<string>(metadata.skills),souls=new Set<string>(metadata.souls);
export const hasRegisteredSkill=(name:string)=>skills.has(name);
export const hasRegisteredSoul=(name:string)=>souls.has(name);
setLegacyHandlerAvailability((_elf,key,kind)=>kind==='skill'||kind==='carry'?hasRegisteredSkill(key):kind==='soul'?hasRegisteredSoul(key):!!key);
