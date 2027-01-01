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
 const rank=Number(membership.role?.rank||0),role=String(membership.role?.name||'');
 const normalized=role.toLowerCase().replace(/[‐‑‒–—]/g,'-');
 const canOverride=normalized.includes('founder')||normalized.includes('co-founder')||normalized.includes('co founder');
 return {userId:String(entry.userId),username:String(membership.user?.username||entry.username||'Reviewer'),role,rank,canReview:rank>=emRank,canManageSettings:rank>=mjRank,canOverride};
}
module.exports=async(req,res)=>{
 try{
  const staff=await reviewer(req);
  if(!staff)return res.status(401).json({error:'Reviewer access denied. Use your assigned private reviewer access code and make sure your Roblox account is in the group.'});
  const client=db();
  if(req.method==='GET'){
   if(!staff.canReview)return res.status(403).json({error:'Executive Manager (EM) rank or above is required to access the review dashboard.'});
   const [{data,error},{data:setting, error:settingError},{data:votes,error:voteError}]=await Promise.all([
    client.from('executive_applications').select('*').order('created_at',{ascending:false}).limit(300),
    client.from('application_settings').select('is_open').eq('id',1).maybeSingle(),
    client.from('executive_application_votes').select('application_id,reviewer_user_id,reviewer_username,reviewer_role,created_at').eq('vote','approve')
   ]);
   if(error)throw error;if(settingError)throw settingError;if(voteError)throw voteError;
   const applications=(data||[]).map(a=>({...a,approval_count:(votes||[]).filter(v=>String(v.application_id)===String(a.id)).length,approvals:(votes||[]).filter(v=>String(v.application_id)===String(a.id))}));
   return res.status(200).json({applications,isOpen:setting?.is_open!==false,reviewer:{username:staff.username,role:staff.role,rank:staff.rank,canManageSettings:staff.canManageSettings,canOverride:staff.canOverride}});
  }
  if(req.method==='POST'){
   if(!staff.canManageSettings)return res.status(403).json({error:'Managing Junior (MJ) rank or above is required to close or reopen applications.'});
   const {is_open}=req.body||{};if(typeof is_open!=='boolean')return res.status(400).json({error:'Provide is_open as true or false.'});
   const {error}=await client.from('application_settings').upsert({id:1,is_open,updated_at:new Date().toISOString()},{onConflict:'id'});
   if(error)throw error;return res.status(200).json({ok:true,isOpen:is_open});
  }
  if(req.method==='PATCH'){
   if(!staff.canReview)return res.status(403).json({error:'Executive Manager (EM) rank or above is required to review applications.'});
   const {id,action,review_note}=req.body||{};if(!id)return res.status(400).json({error:'Application ID is required.'});
   const {data:app,error:appError}=await client.from('executive_applications').select('id,status').eq('id',id).maybeSingle();
   if(appError)throw appError;if(!app)return res.status(404).json({error:'Application not found.'});
   if(action==='approve'){
    if(app.status==='accepted')return res.status(200).json({ok:true,approvalCount:3,status:'accepted'});
    if(app.status==='rejected')return res.status(409).json({error:'This application has been rejected.'});
    const {error}=await client.from('executive_application_votes').upsert({application_id:id,reviewer_user_id:staff.userId,reviewer_username:staff.username,reviewer_role:staff.role,vote:'approve'},{onConflict:'application_id,reviewer_user_id',ignoreDuplicates:true});
    if(error)throw error;
    const {count,error:countError}=await client.from('executive_application_votes').select('*',{count:'exact',head:true}).eq('application_id',id).eq('vote','approve');
    if(countError)throw countError;
    const approvalCount=count||0;
    if(approvalCount>=3){const {error:updateError}=await client.from('executive_applications').update({status:'accepted',review_note:String(review_note||'').slice(0,2000),updated_at:new Date().toISOString()}).eq('id',id);if(updateError)throw updateError;}
    else if(app.status==='pending'){const {error:updateError}=await client.from('executive_applications').update({status:'under_review',updated_at:new Date().toISOString()}).eq('id',id);if(updateError)throw updateError;}
    return res.status(200).json({ok:true,approvalCount,status:approvalCount>=3?'accepted':'under_review'});
   }
   if(action==='override_accept'){
    if(!staff.canOverride)return res.status(403).json({error:'Only a verified Founder or Co-Founder can override the three-approval requirement.'});
    const {error}=await client.from('executive_applications').update({status:'accepted',review_note:String(review_note||'').slice(0,2000),updated_at:new Date().toISOString()}).eq('id',id);
    if(error)throw error;return res.status(200).json({ok:true,approvalCount:3,status:'accepted',overridden:true});
   }
   if(action==='reject'){
    const {error}=await client.from('executive_applications').update({status:'rejected',review_note:String(review_note||'').slice(0,2000),updated_at:new Date().toISOString()}).eq('id',id);
    if(error)throw error;return res.status(200).json({ok:true,status:'rejected'});
   }
   if(action==='under_review'){
    const {error}=await client.from('executive_applications').update({status:'under_review',review_note:String(review_note||'').slice(0,2000),updated_at:new Date().toISOString()}).eq('id',id);
    if(error)throw error;return res.status(200).json({ok:true,status:'under_review'});
   }
   return res.status(400).json({error:'Unknown review action.'});
  }
  return res.status(405).json({error:'Method not allowed'});
 }catch(e){return res.status(500).json({error:e.message||'Review request failed.'})}
};