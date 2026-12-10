// Mock of the Supabase REST/auth endpoints so the UI can be exercised without a backend (not a faithful database).
const REF='ppegbmqkcdwopakewetl', UID='11111111-2222-3333-4444-555555555555';
const b64=o=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');
const jwt=p=>`${b64({alg:'HS256',typ:'JWT'})}.${b64(p)}.sig`;
function session(name='ايوب رضاء'){const now=Math.floor(Date.now()/1000);return{access_token:jwt({sub:UID,role:'authenticated',exp:now+3600,email:'admin@test.ly'}),token_type:'bearer',expires_in:3600,expires_at:now+3600,refresh_token:'rt-x',user:{id:UID,aud:'authenticated',role:'authenticated',email:'admin@test.ly',user_metadata:{full_name:name}}}}
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS','access-control-expose-headers':'content-range'};
const now=()=>new Date().toISOString();
function demoData(role){
  const sites=[
    {id:'s1',owner_id:UID,name:'متجر الورد',slug:'flowers',site_type:'store',status:'published',url:'https://flowers.ibtkar.ly',created_at:now(),config:{brief:{name:'متجر الورد',type:'store'},html:'<html><body style="font-family:sans-serif"><h1>متجر الورد</h1></body></html>'}},
    {id:'s2',owner_id:UID,name:'مطعم المشويات',slug:'grill',site_type:'restaurant',status:'draft',created_at:now(),config:{brief:{name:'مطعم المشويات',type:'restaurant'}}},
    {id:'s3',owner_id:UID,name:'شركة الصيانة',slug:'fix',site_type:'company',status:'building',created_at:now(),config:{}},
  ];
  return {
    profiles:[{id:UID,full_name:'ايوب رضاء',role,lang:'ar',status:'active',created_at:now(),phone:null}],
    websites:sites, notifications:[{id:'n1',user_id:UID,title:'تم نشر موقعك',body:'موقع متجر الورد صار منشوراً',created_at:now(),read_at:null}],
    plans:[{id:'p1',code:'free',name_ar:'مجاني',name_en:'Free',price:0,websites_limit:1,storage_mb:512,edits_per_month:0,features:['موقع واحد'],sort:1,active:true},{id:'p2',code:'pro',name_ar:'احترافي',name_en:'Pro',price:49,websites_limit:5,storage_mb:5120,edits_per_month:20,popular:true,features:['5 مواقع','دعم'],sort:2,active:true}],
    banners:[], support_tickets:[{id:'t1',user_id:UID,subject:'سؤال عن النطاق',status:'open',created_at:now()}],
    platform_settings:[{key:'public.svc_apps',value:'open'},{key:'public.svc_bot',value:'soon'},{key:'public.svc_khatm',value:'soon'},{key:'public.price_domain',value:'40'},{key:'public.price_email',value:'10'},{key:'public.maintenance',value:'off'}],
    modification_requests:[], service_requests:[
      {id:'r1',user_id:UID,kind:'domain',wanted:'flowers.ly',notes:null,price:40,currency:'LYD',status:'awaiting_payment',receipt_path:null,pay_ref:null,paid_at:null,admin_note:null,created_at:now()},
      {id:'r2',user_id:UID,kind:'email',wanted:'info@flowers.ly',notes:null,price:10,currency:'LYD',status:'in_progress',receipt_path:UID+'/svc-r2.png',pay_ref:'TX-77',paid_at:now(),admin_note:'نجهّز البريد خلال يومين',created_at:now()},
      {id:'r3',user_id:UID,kind:'domain',wanted:'rose.ly',notes:'للمتجر',price:40,currency:'LYD',status:'receipt_sent',receipt_path:UID+'/svc-r3.png',pay_ref:'TX-88',paid_at:null,admin_note:null,created_at:now()}], deployments:[], site_orders:[], site_bookings:[], analytics_events:[], contracts:[], invoices:[]
  };
}
async function install(context, {role='customer', signedIn=true, lang='ar', dark=false, tables={}, rpc={}, persist=false}={}){
  const T={...demoData(role),...tables}; const calls=[]; const sess=session();
  await context.addInitScript(([ref,s,isIn,lg,dk])=>{try{if(isIn)localStorage.setItem(`sb-${ref}-auth-token`,JSON.stringify(s));localStorage.setItem('lang',lg);if(dk)localStorage.setItem('theme','dark');localStorage.setItem('ibk-perf','hi')}catch(e){}},[REF,sess,signedIn,lang,dark]);
  await context.route('**/*supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    let body=null;try{body=req.postDataJSON()}catch{body=req.postData()}
    if(method==='OPTIONS')return route.fulfill({status:204,headers:CORS});
    const D=+process.env.MOCK_DELAY||0; if(D) await new Promise(r=>setTimeout(r,D));
    calls.push({method,url:url.pathname+url.search,body});
    const json=(st,d,x={})=>route.fulfill({status:st,headers:{...CORS,'content-type':'application/json',...x},body:JSON.stringify(d)});
    if(url.pathname.startsWith('/auth/v1/token'))return json(200,session());
    if(url.pathname.startsWith('/auth/v1/user'))return json(200,sess.user);
    if(url.pathname.startsWith('/auth/v1/'))return json(200,{});
    if(url.pathname.startsWith('/functions/v1/'))return json(200,{ok:true});
    if(url.pathname.startsWith('/storage/v1/object/sign/'))return json(200,{signedURL:url.pathname.replace('/storage/v1','')+'?token=t'});
    if(url.pathname.startsWith('/rest/v1/rpc/')){const fn=url.pathname.split('/')[4];
      if(persist&&fn==='request_publish'){const w=(T.websites||[]).find(x=>x.id===(body&&body.p_site));if(w){w.status='published';w.url=w.url||`https://${w.slug}.ibtkar.ly`}return json(200,'dep-1')}
      const R={my_apps_quota:{allowed:1,used:0},get_published_site:null,site_publish_block:null,slug_available:true,service_request_receipt:{ok:true},service_request_cancel:{ok:true},service_request_review:{ok:true},push_subscribe:{ok:true},push_unsubscribe:{ok:true},
        assistant_status:{access:'soon',plan:'free',links:[],calls_30d:0,limit:{calls:120,window_min:10}},assistant_activity:{retention_days:30,items:[]},assistant_link_create:'0123456789abcdef'.repeat(4),oauth_authorize_info:{name:'Claude',kind:'claude',host:'claude.ai',access:'ok'},oauth_approve:'ab'.repeat(32),assistant_link_update:null,assistant_link_revoke:null,
        admin_assistants_overview:{switch:'soon',links:[],calls_30d:0,failed_30d:0,active_7d:0,by_tool:{}},admin_assistant_revoke:null,...rpc};
      /* an rpc mock may be a function (body,tables)=>value for stateful flows; {__err:'code'} answers like a failing function */
      const v=fn in R?R[fn]:true,out=typeof v==='function'?v(body,T):v;
      if(out&&out.__err)return json(400,{code:out.code||'P0001',message:out.__err});
      return json(200,out)}
    if(url.pathname.startsWith('/rest/v1/')){
      const table=url.pathname.split('/')[3];const accept=req.headers()['accept']||'';let rows=T[table]||[];
      const flt=(rs)=>{for(const [k,v] of url.searchParams){if(['select','order','limit','offset'].includes(k))continue;const m=/^eq\.(.*)$/.exec(v);if(m)rs=rs.filter(r=>String(r[k])===m[1]);if(v==='is.null')rs=rs.filter(r=>r[k]==null);if(v==='not.is.null')rs=rs.filter(r=>r[k]!=null);const i=/^in\.\((.*)\)$/.exec(v);if(i){const set=i[1].split(',');rs=rs.filter(r=>set.includes(String(r[k])))}}return rs};
      if(persist&&method==='PATCH'){const hit=flt(T[table]||[]);hit.forEach(r=>Object.assign(r,body));if(accept.includes('vnd.pgrst.object'))return json(hit.length?200:406,hit[0]||{code:'PGRST116',message:'no rows'});return json(200,hit)}
      if(method==='GET'||method==='HEAD'){
        rows=flt(rows);
        const range={'content-range':`0-${Math.max(rows.length-1,0)}/${rows.length}`};
        if(method==='HEAD')return route.fulfill({status:200,headers:{...CORS,...range}});
        if(accept.includes('vnd.pgrst.object'))return json(rows.length?200:406,rows[0]||{code:'PGRST116',message:'no rows'},range);
        return json(200,rows,range)}
      const echo=Array.isArray(body)?body:[{id:'new-'+Math.random().toString(36).slice(2,8),...(body||{})}];
      if(accept.includes('vnd.pgrst.object'))return json(201,echo[0]);
      return json(method==='POST'?201:200,echo)}
    return json(200,{});
  });
  return {T,calls};
}
module.exports={install,UID,REF};
