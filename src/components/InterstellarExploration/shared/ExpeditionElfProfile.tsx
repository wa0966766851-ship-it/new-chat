import React from 'react';
import type {Elf} from '../../../types';
import ExpeditionDialog from './ExpeditionDialog';
const Profile=React.lazy(()=>import('../../ElfReadOnlyProfile').then(m=>({default:m.ElfReadOnlyProfile})));
export default function ExpeditionElfProfile({elf,onClose}:{elf:Elf;onClose:()=>void}){
 return <ExpeditionDialog title={`精靈詳情 · ${elf.name}`} onClose={onClose}><React.Suspense fallback={<p role="status">載入精靈詳情…</p>}><Profile elf={elf} battleMode="PVE" battleSide="p1" onClose={onClose} subtitle="本次探索的精靈資料；查看不修改技能或養成"/></React.Suspense></ExpeditionDialog>;
}
