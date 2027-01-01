const {createClient}=require('@supabase/supabase-js');
const {requireExecutiveSession}=require('../lib/executive-auth');
const {requireSession}=require('../lib/roblox-auth');
const GROUP_ID=655061088;
const db=()=>{if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Storage is not configured.');return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})};
function staffFor(req){const access=requireExecutiveSession(req);const rb=requireSession(req);if(!access||!rb||!rb.canReview||!rb.userId)return null;return {userId:String(rb.userId),username:String(rb.username||'Roblox reviewer'),role:String(rb.role||'Group member'),rank:Number(rb.rank||0),canReview:true,canManageSettings:!!rb.canManageSettings,canOverride:!!rb.canOverride};}
async function notify(client,app,status,comment){
 if(!process.env.DISCORD_BOT_TOKEN||!app.discord_id)return;
 const token=process.env.DISCORD_BOT_TOKEN;
 let state='failed',detail='';
 try{
  const dm=await fetch('https://discord.com/api/v10/users/@me/channels',{method:'POST',headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},body:JSON.stringify({recipient_id:String(app.discord_id)})});
  const channel=await dm.json();if(!dm.ok)throw Error(channel.message||'Could not open applicant DM.');
  const decision=status==='accepted'?'accepted':'rejected';
  const message='Your Emberz Bakery '+app.department+' executive application has been '+decision+'.'+(comment?'\\n\\nReviewer feedback: '+comment:'');
  const sent=await fetch('https://discord.com/api/v10/channels/'+channel.id+'/messages',{method:'POST',headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},body:JSON.stringify({content:message})});
  const result=await sent.json();if(!sent.ok)throw Error(result.message||'Discord message failed.');
  state='sent';
 }catch(e){detail=String(e.message||e).slice(0,1000);}
 try{await client.from('executive_notification_logs').insert({application_id:app.id,discord_id:String(app.discord_id),status,state,detail});}catch(e){console.error('Notification log failed',e.message);}
}
module.exports=async(req,res)=>{
 try{
  const staff=staffFor(req);
  if(!requireExecutiveSession(req))return res.status(401).json({error:'Enter the executive access password first.'});
  if(!staff)return res.status(401).json({error:'Verify your Roblox account in the Emberz Bakery group before reviewing applications.'});
  const client=db();
  if(req.method==='GET'){
   const [{data,error},{data:setting,error:settingError},{data:votes,error:voteError}]=await Promise.all([
    client.from('executive_applications').select('*').order('created_at',{ascending:false}).limit(300),
    client.from('application_settings').select('is_open').eq('id',1).maybeSingle(),
    client.from('executive_application_votes').select('application_id,reviewer_user_id,reviewer_username,reviewer_role,vote,comment,created_at').order('created_at',{ascending:true})
   ]);
   if(error)throw error;if(settingError)throw settingError;if(voteError)throw voteError;
   const applications=(data||[]).map(a=>{const history=(votes||[]).filter(v=>String(v.application_id)===String(a.id));return {...a,approval_count:history.filter(v=>v.vote==='approve').length,rejection_count:history.filter(v=>v.vote==='reject').length,review_history:history};});
   return res.status(200).json({applications,isOpen:setting?.is_open!==false,reviewer:{username:staff.username,role:staff.role,rank:staff.rank,canManageSettings:staff.canManageSettings,canOverride:staff.canOverride}});
  }
  if(req.method==='POST'){
   if(!staff.canManageSettings)return res.status(403).json({error:'Your verified Roblox rank cannot manage application settings.'});
   const {is_open}=req.body||{};if(typeof is_open!=='boolean')return res.status(400).json({error:'Provide is_open as true or false.'});
   const {error}=await client.from('application_settings').upsert({id:1,is_open,updated_at:new Date().toISOString()},{onConflict:'id'});if(error)throw error;
   return res.status(200).json({ok:true,isOpen:is_open});
  }
  if(req.method==='PATCH'){
   const {id,action,review_note,comment}=req.body||{};if(!id)return res.status(400).json({error:'Application ID is required.'});
   const {data:app,error:appError}=await client.from('executive_applications').select('*').eq('id',id).maybeSingle();if(appError)throw appError;if(!app)return res.status(404).json({error:'Application not found.'});
   const note=String(comment??review_note??'').trim().slice(0,2000);
   if(action==='approve'||action==='reject'){
    if(app.status==='accepted'||app.status==='rejected')return res.status(409).json({error:'This application already has a final decision.'});
    if(!note)return res.status(400).json({error:'Add a reviewer comment before submitting your vote.'});
    const {error}=await client.from('executive_application_votes').insert({application_id:id,reviewer_user_id:staff.userId,reviewer_username:staff.username,reviewer_role:staff.role,vote:action,comment:note});
    if(error){if(error.code==='23505')return res.status(409).json({error:'You have already voted on this application. Each reviewer gets one vote.'});throw error;}
    const [{count:approvals,error:ae},{count:rejections,error:re}]=await Promise.all([
      client.from('executive_application_votes').select('*',{count:'exact',head:true}).eq('application_id',id).eq('vote','approve'),
      client.from('executive_application_votes').select('*',{count:'exact',head:true}).eq('application_id',id).eq('vote','reject')
    ]);
    if(ae)throw ae;if(re)throw re;
    let status='under_review';if((approvals||0)>=3)status='accepted';else if((rejections||0)>=5)status='rejected';
    const patch={status,updated_at:new Date().toISOString()};if(status!=='under_review')patch.review_note=note;
    const {error:updateError}=await client.from('executive_applications').update(patch).eq('id',id);if(updateError)throw updateError;
    if(status==='accepted'||status==='rejected')await notify(client,app,status,note);
    return res.status(200).json({ok:true,approvalCount:approvals||0,rejectionCount:rejections||0,status});
   }
   if(action==='override_accept'){
    if(!staff.canOverride)return res.status(403).json({error:'Founder/Co-Founder override requires a verified Founder or Co-Founder Roblox rank.'});
    if(!note)return res.status(400).json({error:'Add a reason for the override.'});
    if(app.status==='rejected')return res.status(409).json({error:'A rejected application cannot be overridden here.'});
    const {error}=await client.from('executive_applications').update({status:'accepted',review_note:'Founder/Co-Founder override: '+note,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;
    await notify(client,app,'accepted','Founder/Co-Founder override: '+note);
    return res.status(200).json({ok:true,status:'accepted',overridden:true});
   }
   if(action==='under_review'){
    if(!staff.canManageSettings)return res.status(403).json({error:'Your verified Roblox rank cannot change application status manually.'});
    const {error}=await client.from('executive_applications').update({status:'under_review',review_note:note,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;
    return res.status(200).json({ok:true,status:'under_review'});
   }
   return res.status(400).json({error:'Unknown review action.'});
  }
  return res.status(405).json({error:'Method not allowed'});
 }catch(e){console.error('Review API error',e);return res.status(500).json({error:e.message||'Review request failed.'});}
};
