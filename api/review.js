const {createClient}=require('@supabase/supabase-js');
const {timingSafeEqual}=require('crypto');
const GROUP_ID=655061088;
const db=()=>{if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Storage is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.');return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})};
function safeEqual(a,b){const x=Buffer.from(String(a));const y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)}
function reviewerCodes(){try{const value=JSON.parse(process.env.REVIEWER_ACCESS_CODES||'[]');return Array.isArray(value)?value:[]}catch{return []}}
async function reviewer(req){
 const header=String(req.headers.authorization||'');if(!header.startsWith('Bearer '))return null;
 const code=header.slice(7);if(!code)return null;
 const entry=reviewerCodes().find(x=>typeof x.code==='string'&&safeEqual(x.code,code)&&/^\d+$/.test(String(x.userId||'')));
 if(!entry)return null;
 const [membershipResponse,rolesResponse]=await Promise.all([
  fetch('https://groups.roblox.com/v2/users/'+encodeURIComponent(entry.userId)+'/groups/roles'),
  fetch('https://groups.roblox.com/v1/groups/'+GROUP_ID+'/roles')
 ]);
 if(!membershipResponse.ok||!rolesResponse.ok)throw Error('Roblox group verification is temporarily unavailable. Try again.');
 const [membershipData,rolesData]=await Promise.all([membershipResponse.json(),rolesResponse.json()]);
 const membership=(membershipData.data||[]).find(x=>Number(x.group?.id)===GROUP_ID);
 if(!membership)return null;
 const roles=rolesData.roles||rolesData.data||[];
 const roleRank=(needle)=>{const role=roles.find(r=>String(r.name||'').toLowerCase().includes(needle));return role?Number(role.rank):null};
 const emRank=roleRank('executive manager');
 const mjRank=roleRank('managing junior');
 if(emRank===null||mjRank===null)throw Error('Could not identify the Executive Manager and Managing Junior ranks in the Roblox group.');
 const rank=Number(membership.role?.rank||0);
 return {userId:String(entry.userId),username:String(membership.user?.username||entry.username||'Reviewer'),role:String(membership.role?.name||''),rank,canReview:rank>=emRank,canManageSettings:rank>=mjRank};
}
module.exports=async(req,res)=>{
 try{
  const staff=await reviewer(req);
  if(!staff)return res.status(401).json({error:'Reviewer access denied. Use your assigned private reviewer access code and make sure your Roblox account is in the group.'});
  if(req.method==='GET'){
   if(!staff.canReview)return res.status(403).json({error:'Executive Manager (EM) rank or above is required to access the review dashboard.'});
   const client=db();
   const [{data,error},{data:setting, error:settingError}]=await Promise.all([
    client.from('executive_applications').select('*').order('created_at',{ascending:false}).limit(300),
    client.from('application_settings').select('is_open').eq('id',1).maybeSingle()
   ]);
   if(error)throw error;if(settingError)throw settingError;
   return res.status(200).json({applications:data||[],isOpen:setting?.is_open!==false,reviewer:{username:staff.username,role:staff.role,rank:staff.rank,canManageSettings:staff.canManageSettings}});
  }
  if(req.method==='POST'){
   if(!staff.canManageSettings)return res.status(403).json({error:'Managing Junior (MJ) rank or above is required to close or reopen applications.'});
   const {is_open}=req.body||{};if(typeof is_open!=='boolean')return res.status(400).json({error:'Provide is_open as true or false.'});
   const {error}=await db().from('application_settings').upsert({id:1,is_open,updated_at:new Date().toISOString()},{onConflict:'id'});
   if(error)throw error;return res.status(200).json({ok:true,isOpen:is_open});
  }
  if(req.method==='PATCH'){
   if(!staff.canReview)return res.status(403).json({error:'Executive Manager (EM) rank or above is required to review applications.'});
   const {id,status,review_note}=req.body||{};
   if(!id||!['pending','under_review','rejected'].includes(status))return res.status(400).json({error:'Invalid application update.'});
   const {error}=await db().from('executive_applications').update({status,review_note:String(review_note||'').slice(0,2000),updated_at:new Date().toISOString()}).eq('id',id);
   if(error)throw error;return res.status(200).json({ok:true});
  }
  return res.status(405).json({error:'Method not allowed'});
 }catch(e){return res.status(500).json({error:e.message||'Review request failed.'})}
};