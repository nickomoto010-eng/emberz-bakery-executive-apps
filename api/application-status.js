const {createClient}=require('@supabase/supabase-js');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 try{
  if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Applications storage is not configured.');
  const client=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
  const {data,error}=await client.from('application_settings').select('is_open').eq('id',1).maybeSingle();
  if(error)throw error;
  const isOpen=!!data&&data.is_open===true;
  res.setHeader('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');
  return res.status(200).json({isOpen,message:isOpen?'Applications are currently open.':'Applications are currently closed.'});
 }catch(e){return res.status(503).json({isOpen:false,error:'Application availability could not be verified. Applications are temporarily unavailable.'})}
};