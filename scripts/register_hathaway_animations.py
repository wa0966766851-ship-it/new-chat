"""Register the three Hathaway skins' reviewed official animation bundles (2026-12-03).

只註冊 docs/audits/2026-12-03-hathaway-animation-candidates.json 裡逐檔解析過的三個來源。
朝向先以 facingVerified:false 註冊，必須以正式播放器截圖核對後才能改為 true；
資料來源、sha256、序列都取自解析結果，不猜測。
"""
import pathlib,json

root=pathlib.Path(__file__).resolve().parent.parent
rows=json.loads((root/'docs/audits/2026-12-03-hathaway-animation-candidates.json').read_text(encoding='utf8'))
# skinId -> bundle id；名稱对应 skin 显示名
review={
 'hathaway-original':('hathawayOriginal','幻世·海瑟薇',3529),
 'hathaway-police':('hathawayPolice','時空女警',1400299),
 'hathaway-moe':('hathawayMoe','萌瞳薇薇',1400239),
}
by_id={int(r['id']):r for r in rows}
lines=[]
for skin_id,(key,name,resource) in review.items():
 row=by_id[resource]
 assert row['parsed']['clip']==f'{resource}.pet',row['parsed']
 value={
  'name':name,'body':f'/seer/body/{resource}.png',**row['parsed'],
  'physicalMotion':'stationary','facing':'right','facingVerified':False,
  'hash':row['path'],'size':row['fileSize'],'sha256':row['sha256'],'source':row['source'],
 }
 lines.append(' '+key+': '+json.dumps(value,ensure_ascii=False,separators=(',',':'))+',')

p=root/'src/battle/petAnimationAssets.ts'
text=p.read_text(encoding='utf8')
anchor='} as const satisfies Record<string, PetAnimationAsset>;'
if ' hathawayOriginal:' in text:
 raise ValueError('Already registered; inspect before modifying')
comment='\n // 2026-12-03：幻世·海瑟薇三款外觀的官方原生動作（3529／1400299／1400239）。\n // 逐檔解析序列見 docs/audits/2026-12-03-hathaway-animation-candidates.json；朝向待正式播放器截圖核對。\n'
p.write_text(text.replace(anchor,comment+'\n'.join(lines)+'\n'+anchor),encoding='utf8')

p=root/'src/data/elfSkins.ts'
text=p.read_text(encoding='utf8')
old="...[{id:'hathaway-original',name:'幻世·海瑟薇',resource:3529},{id:'hathaway-police',name:'時空女警',resource:1400299},{id:'hathaway-moe',name:'萌瞳薇薇',resource:1400239}].map(s=>({id:s.id,name:s.name,elfId:'5058',elfName:'幻世·海瑟薇',body:`/seer/body/${s.resource}.png`,head:`/seer/head/${s.resource}.png`})),"
new="...[{id:'hathaway-original',name:'幻世·海瑟薇',resource:3529,animationAssetId:'hathawayOriginal' as const},{id:'hathaway-police',name:'時空女警',resource:1400299,animationAssetId:'hathawayPolice' as const},{id:'hathaway-moe',name:'萌瞳薇薇',resource:1400239,animationAssetId:'hathawayMoe' as const}].map(s=>({id:s.id,name:s.name,elfId:'5058',elfName:'幻世·海瑟薇',body:`/seer/body/${s.resource}.png`,head:`/seer/head/${s.resource}.png`,animationAssetId:s.animationAssetId})),"
if old not in text:
 raise ValueError('Hathaway skin map not found; inspect before modifying')
p.write_text(text.replace(old,new),encoding='utf8')
print('registered:',', '.join(k for k,_,_ in review.values()))
