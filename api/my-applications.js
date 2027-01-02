const {createClient}=require('@supabase/supabase-js');
const {requireSession}=require('../lib/roblox-auth');
const db=()=>{if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Applications storage is not configured.');return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})};
module.exports=async(req,res)=>{
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 try{
  const session=requireSession(req);
  if(!session)return res.status(401).json({error:'Sign in with Roblox to view your applications.'});
  const {data,error}=await db().from('executive_applications')
   .select('id,department,status,discord_verification_status,discord_verification_reason,created_at,updated_at,tracking_token')
   .eq('roblox_user_id',String(session.userId))
   .order('created_at',{ascending:false});
  if(error)throw error;
  return res.status(200).json({applications:data||[]});
 }catch(e){return res.status(500).json({error:e.message||'Could not load your applications.'})}
};