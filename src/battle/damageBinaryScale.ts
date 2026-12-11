/** Numeric representation only: gameplay caps, shields and immunities still run afterward. */
export function scaleDamageByPowerOfTwo(value:number,exponent=0):number{
 if(value===0||exponent===0)return value;
 if(!(value>0))return 0;
 const log=Math.log2(value)+exponent;
 if(log>=1024)return Number.MAX_VALUE;
 if(log< -1074)return 0;
 const result=Math.abs(exponent)<1024?value*2**exponent:2**log;
 return Number.isFinite(result)?result:Number.MAX_VALUE;
}
