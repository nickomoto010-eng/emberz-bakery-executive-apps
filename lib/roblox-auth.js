const crypto=require('crypto');
const COOKIE='emberz_rb_session';
function secret(){const s=process.env.ROBLOX_SESSION_SECRET;if(!s||s.length<32)throw Error('ROBLOX_SESSION_SECRET must be set to a random value of at least 32 characters in Vercel.');return s}
function b64(v){return Buffer.from(v).toString('base64url')}
function seal(value){const body=b64(JSON.stringify(value));const sig=crypto.createHmac('sha256',secret()).update(body).digest('base64url');return body+'.'+sig}
function unseal(token){try{const [body,sig]=String(token||'').split('.');if(!body||!sig)return null;const expected=crypto.createHmac('sha256',secret()).update(body).digest();const actual=Buffer.from(sig,'base64url');if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return null;const value=JSON.parse(Buffer.from(body,'base64url').toString());if(!value||!value.exp||value.exp<Date.now())return null;return value}catch{return null}}
function cookies(req){return Object.fromEntries(String(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(Boolean).map(v=>{const i=v.indexOf('=');return [v.slice(0,i),decodeURIComponent(v.slice(i+1))]}))}
function cookie(name,value,maxAge){return name+'='+encodeURIComponent(value)+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+maxAge}
function getSession(req){return unseal(cookies(req)[COOKIE])}
function requireSession(req){const s=getSession(req);if(!s||!/^\d+$/.test(String(s.userId||'')))return null;return s}
function setSession(res,session){res.setHeader('Set-Cookie',cookie(COOKIE,seal({...session,exp:Date.now()+8*60*60*1000}),28800))}
function clearOAuth(res){return cookie('emberz_rb_oauth','',0)}
module.exports={COOKIE,seal,unseal,cookies,cookie,getSession,requireSession,setSession,clearOAuth};
