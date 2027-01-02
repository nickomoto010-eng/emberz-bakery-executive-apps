const crypto=require('crypto');
const {createClient}=require('@supabase/supabase-js');
const {cookies,seal,cookie,requireSession}=require('../../../lib/roblox-auth');
const db=()=>createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
module.exports=async(req,res)=>{
 try{
  const session=requireSession(req);if(!session)return res.status(401).send('Sign in with Roblox before verifying Discord.');
  const clientId=process.env.DISCORD_OAUTH_CLIENT_ID;
  if(!clientId||!process.env.DISCORD_OAUTH_CLIENT_SECRET)throw Error('Discord OAuth is not configured yet. Add DISCORD_OAUTH_CLIENT_ID and DISCORD_OAUTH_CLIENT_SECRET in Vercel.');
  if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Application storage is not configured.');
  const id=String(req.query.applicationId||''),trackingToken=String(req.query.trackingToken||'');
  if(!/^\d+$/.test(id)||!/^[a-f0-9]{48}$/.test(trackingToken))return res.status(400).send('Invalid application verification request.');
  const client=db();const {data:app,error}=await client.from('executive_applications').select('id,roblox_user_id,tracking_token').eq('id',id).eq('tracking_token',trackingToken).maybeSingle();
  if(error)throw error;if(!app||String(app.roblox_user_id)!==String(session.userId))return res.status(403).send('This application does not belong to your signed-in Roblox account.');
  const state=crypto.randomBytes(32).toString('base64url');
  const payload=seal({state,applicationId:id,trackingToken,robloxUserId:String(session.userId),exp:Date.now()+10*60*1000});
  res.setHeader('Set-Cookie',cookie('emberz_discord_oauth',payload,600));
  const redirect='https://emberz-bakery-executive-apps.vercel.app/api/auth/discord/callback';
  const url=new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id',clientId);url.searchParams.set('redirect_uri',redirect);
  url.searchParams.set('response_type','code');url.searchParams.set('scope','identify');url.searchParams.set('state',state);
  return res.redirect(302,url.toString());
 }catch(e){return res.status(500).send(String(e.message||'Could not start Discord verification.'))}
};