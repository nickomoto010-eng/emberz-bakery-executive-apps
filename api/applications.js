const {createClient}=require('@supabase/supabase-js');
const {randomBytes}=require('crypto');
const {requireSession}=require('../lib/roblox-auth');
const db=()=>{if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Applications storage is not configured.');return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})};
module.exports=async(req,res)=>{
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Method not allowed'});
 try{
  const session=requireSession(req);
  if(req.method==='GET'){
   if(!session)return res.status(401).json({error:'Sign in with Roblox to view your applications.'});
   const {data,error}=await db().from('executive_applications')
    .select('id,department,status,created_at,updated_at,tracking_token,discord_username,discord_verification_status,discord_verification_reason,discord_verified_at')
    .eq('roblox_user_id',String(session.userId))
    .order('created_at',{ascending:false});
   if(error)throw error;
   return res.status(200).json({applications:data||[]});
  }
  if(!session)return res.status(401).json({error:'Sign in with Roblox before applying.'});
  const b=req.body||{},departments=['Staffing','Public Relations'];
  if(!departments.includes(b.department))return res.status(400).json({error:'Choose a valid department.'});
  if(!b.discordUsername||!/^[0-9]{17,20}$/.test(String(b.discordId||''))||!Array.isArray(b.answers)||b.answers.length<1||b.answers.some(a=>!a.question||!String(a.answer||'').trim()))return res.status(400).json({error:'Complete all required fields and questions.'});
  const client=db();
  // Fail closed: applications are accepted only when the settings row explicitly says open.
  const {data:setting,error:settingError}=await client.from('application_settings').select('is_open').eq('id',1).maybeSingle();
  if(settingError)throw settingError;
  if(!setting||setting.is_open!==true)return res.status(423).json({error:'Applications are currently closed. Submissions are disabled until the Executive Team reopens applications.'});
  const {data:existing,error:existingError}=await client.from('executive_applications').select('id,status').eq('roblox_user_id',String(session.userId)).eq('department',b.department).in('status',['pending','under_review']).limit(1);
  if(existingError)throw existingError;
  if(existing?.length)return res.status(409).json({error:'You already have an active '+b.department+' application. You can apply again after it has been checked and receives a final decision.'});
  const trackingToken=randomBytes(24).toString('hex');
  const {data,error}=await client.from('executive_applications').insert({department:b.department,roblox_user_id:String(session.userId),roblox_username:String(session.username),display_name:String(session.displayName||''),group_role:String(session.role||'Member'),discord_username:String(b.discordUsername),discord_id:String(b.discordId),answers:b.answers,status:'pending',tracking_token:trackingToken}).select('id').single();
  if(error){if(error.code==='23505')return res.status(409).json({error:'You already have an active application for this department.'});throw error}
  return res.status(201).json({id:data.id,trackingToken});
 }catch(e){return res.status(500).json({error:e.message||'Could not submit application.'})}
};