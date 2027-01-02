const crypto=require('crypto');
const {createClient}=require('@supabase/supabase-js');
const {cookies,seal,unseal,cookie,requireSession}=require('../lib/roblox-auth');
const db=()=>createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
module.exports=async(req,res)=>{
 try{
  const action=String(req.query.action||'start');
  if(action==='start'){
   const session=requireSession(req);if(!session)return res.status(401).send('Sign in with Roblox before verifying Discord.');
   if(!process.env.DISCORD_OAUTH_CLIENT_ID||!process.env.DISCORD_OAUTH_CLIENT_SECRET)throw Error('Discord OAuth is not configured yet. Add DISCORD_OAUTH_CLIENT_ID and DISCORD_OAUTH_CLIENT_SECRET in Vercel.');
   if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Application storage is not configured.');
   const id=String(req.query.applicationId||''),trackingToken=String(req.query.trackingToken||'');
   if(!/^\d+$/.test(id)||!/^[a-f0-9]{48}$/.test(trackingToken))return res.status(400).send('Invalid application verification request.');
   const client=db();const {data:app,error}=await client.from('executive_applications').select('id,roblox_user_id,tracking_token').eq('id',id).eq('tracking_token',trackingToken).maybeSingle();
   if(error)throw error;if(!app||String(app.roblox_user_id)!==String(session.userId))return res.status(403).send('This application does not belong to your signed-in Roblox account.');
   const state=crypto.randomBytes(32).toString('base64url');
   res.setHeader('Set-Cookie',cookie('emberz_discord_oauth',seal({state,applicationId:id,trackingToken,robloxUserId:String(session.userId),exp:Date.now()+10*60*1000}),600));
   const url=new URL('https://discord.com/oauth2/authorize');
   url.searchParams.set('client_id',process.env.DISCORD_OAUTH_CLIENT_ID);url.searchParams.set('redirect_uri','https://emberz-bakery-executive-apps.vercel.app/api/discord-auth?action=callback');
   url.searchParams.set('response_type','code');url.searchParams.set('scope','identify');url.searchParams.set('state',state);
   return res.redirect(302,url.toString());
  }
  if(action!=='callback')return res.status(400).send('Unknown Discord verification action.');
  const pending=unseal(cookies(req).emberz_discord_oauth),session=requireSession(req);
  if(!pending||!req.query.state||req.query.state!==pending.state||!session||String(session.userId)!==String(pending.robloxUserId))throw Error('Discord verification expired or security validation failed. Please try again.');
  if(req.query.error)throw Error('Discord authorization was cancelled.');
  const code=String(req.query.code||'');if(!code)throw Error('Discord did not return an authorization code.');
  const redirect='https://emberz-bakery-executive-apps.vercel.app/api/discord-auth?action=callback';
  const tokenResponse=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.DISCORD_OAUTH_CLIENT_ID,client_secret:process.env.DISCORD_OAUTH_CLIENT_SECRET,grant_type:'authorization_code',code,redirect_uri:redirect})});
  const tokens=await tokenResponse.json();if(!tokenResponse.ok||!tokens.access_token)throw Error(tokens.error_description||tokens.error||'Discord token exchange failed.');
  const userResponse=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+tokens.access_token}});
  const user=await userResponse.json();if(!userResponse.ok||!/^\d{17,20}$/.test(String(user.id||'')))throw Error('Could not authenticate your Discord account.');
  const client=db();const {data:app,error}=await client.from('executive_applications').select('*').eq('id',pending.applicationId).eq('tracking_token',pending.trackingToken).maybeSingle();
  if(error)throw error;if(!app||String(app.roblox_user_id)!==String(session.userId))throw Error('Application ownership could not be confirmed.');
  if(String(user.id)!==String(app.discord_id)){
   const {data:updateData,error:updateError}=await client.from('executive_applications').update({discord_verification_status:'not_verified',discord_verified_user_id:String(user.id),discord_verified_at:null,discord_verification_reason:'The authenticated Discord account ID does not match the Discord ID entered on the application.',updated_at:new Date().toISOString()}).eq('id',app.id).select('id').maybeSingle();if(updateError||!updateData)throw Error('Could not save the Discord verification result. Run migrations/2027-01-02-discord-verification.sql in Supabase SQL Editor, then retry.');
   res.setHeader('Set-Cookie',cookie('emberz_discord_oauth','',0));return res.redirect(302,'/?discordVerification=not_verified');
  }
  if(!process.env.DISCORD_BOT_TOKEN||!process.env.DISCORD_GUILD_ID)throw Error('Discord bot membership verification is not configured. Add DISCORD_BOT_TOKEN and DISCORD_GUILD_ID in Vercel.');
  const memberResponse=await fetch('https://discord.com/api/v10/guilds/'+encodeURIComponent(process.env.DISCORD_GUILD_ID)+'/members/'+encodeURIComponent(user.id),{headers:{Authorization:'Bot '+process.env.DISCORD_BOT_TOKEN}});
  if(memberResponse.status===404){
   const {error:updateError}=await client.from('executive_applications').update({discord_verification_status:'not_verified',discord_verified_user_id:String(user.id),discord_verified_at:null,discord_verification_reason:'Discord account authenticated, but this account is not a member of the Emberz Bakery Discord server.',updated_at:new Date().toISOString()}).eq('id',app.id);if(updateError)throw Error('Could not save the Discord verification result. Run migrations/2027-01-02-discord-verification.sql in Supabase SQL Editor, then retry.');
   res.setHeader('Set-Cookie',cookie('emberz_discord_oauth','',0));return res.redirect(302,'/?discordVerification=not_verified');
  }
  if(!memberResponse.ok)throw Error('Discord membership check is temporarily unavailable (HTTP '+memberResponse.status+'). Please retry verification.');
  const {error:updateError}=await client.from('executive_applications').update({discord_verification_status:'verified',discord_verified_user_id:String(user.id),discord_verified_at:new Date().toISOString(),discord_verification_reason:'Discord account authenticated, submitted ID matched, and server membership confirmed.',discord_username:user.global_name||user.username||app.discord_username,updated_at:new Date().toISOString()}).eq('id',app.id);if(updateError)throw Error('Discord was authenticated, but the result could not be saved. Run migrations/2027-01-02-discord-verification.sql in Supabase SQL Editor, then retry.');
  res.setHeader('Set-Cookie',cookie('emberz_discord_oauth','',0));return res.redirect(302,'/?discordVerification=verified');
 }catch(e){
  res.setHeader('Set-Cookie',cookie('emberz_discord_oauth','',0));
  return res.status(400).send('<!doctype html><meta name="viewport" content="width=device-width"><title>Discord verification</title><body style="font:16px system-ui;background:#170f0b;color:#fff2df;padding:35px"><h2>Discord verification could not be completed</h2><p>'+esc(e.message||'Please try again.')+'</p><a style="color:#e8ad65" href="/">Return to Emberz Bakery</a></body>');
 }
};