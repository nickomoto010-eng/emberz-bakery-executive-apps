const {cookie}=require('../../../lib/roblox-auth');
module.exports=async(req,res)=>{res.setHeader('Set-Cookie',cookie('emberz_rb_session','',0));return res.status(200).json({ok:true})};
