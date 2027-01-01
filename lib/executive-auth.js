const crypto=require('crypto');
const {seal,unseal,cookie,cookies}=require('./roblox-auth');
const NAME='emberz_exec_session';
function requireExecutiveSession(req){const token=cookies(req)[NAME];const s=unseal(token);if(!s||s.kind!=='executive'||!s.reviewerId)return null;return s}
function setExecutiveSession(res,reviewerId){res.setHeader('Set-Cookie',cookie(NAME,seal({kind:'executive',reviewerId,exp:Date.now()+8*60*60*1000}),28800))}
module.exports={requireExecutiveSession,setExecutiveSession};
