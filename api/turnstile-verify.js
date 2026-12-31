// Server-side Turnstile verification. Secret only from Vercel env TURNSTILE_SECRET_KEY.
module.exports=async(req,res)=>{
 if(req.method!=='POST')return res.status(405).json({success:false,error:'Method not allowed'});
 const secret=process.env.TURNSTILE_SECRET_KEY;
 if(!secret)return res.status(503).json({success:false,error:'Turnstile is not configured on the server yet.'});
 const token=req.body&&req.body.token;
 if(!token||typeof token!=='string'||token.length>4096)return res.status(400).json({success:false,error:'Missing verification token.'});
 try{
  const body=new URLSearchParams({secret,response:token});
  const ip=req.headers['x-forwarded-for']; if(ip)body.set('remoteip',String(ip).split(',')[0].trim());
  const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body});
  const d=await r.json().catch(()=>({}));
  if(d.success)return res.status(200).json({success:true});
  return res.status(403).json({success:false,error:'Verification failed. Please retry.'});
 }catch(e){return res.status(502).json({success:false,error:'Verification service unavailable. Please retry.'})}
};
