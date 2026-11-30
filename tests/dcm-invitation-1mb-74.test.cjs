const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const s=html.indexOf('const CM_FILE_MAX_BYTES='),e=html.indexOf('async function hydrateGenericActivityFiles(',s);
assert(s>=0&&e>s,'upload helper must exist');
const store=new Map();
const ctx={window:{fbDb:{},fbDoc:(db,c,id)=>c+'/'+id,fbSetDoc:async(ref,d)=>{assert(JSON.stringify(d).length<1048576,'each Firestore doc must stay under 1 MiB');store.set(ref,d)}},
 isLoggedIn:()=>true,uid:p=>p+'-T1',_docImageCache:new Map(),
 readFileAsDataURL:async f=>'data:application/pdf;base64,'+Buffer.alloc(f.size,7).toString('base64')};
vm.createContext(ctx);vm.runInContext(html.slice(s,e)+';this.up=uploadGenericActivityFile;this.LIM=CM_INVITATION_MAX_BYTES;',ctx);
(async()=>{
 assert.equal(ctx.LIM,1048576);
 await assert.rejects(ctx.up({size:700000,name:'a.pdf',type:'application/pdf'},'A1'),/too large/,'non-invitation files keep the 600 KB limit');
 const r=await ctx.up({size:1000000,name:'Undangan.pdf',type:'application/pdf'},'A1',ctx.LIM);
 const main=store.get('dashboardImages/FILE-T1');assert.equal(main.partCount,2);assert(store.get('dashboardImages/FILE-T1_p1'));
 await assert.rejects(ctx.up({size:1100000,name:'b.pdf',type:'application/pdf'},'A1',ctx.LIM),/too large/);
 // reassembly in fetchDocImageDataUrl
 const fs2=html.indexOf('async function fetchDocImageDataUrl('),fe=html.indexOf('\n}\n',fs2)+2;
 const g={...ctx,window:{fbDb:{},fbDoc:(db,c,id)=>c+'/'+id,fbGetDoc:async ref=>({exists:()=>store.has(ref),data:()=>store.get(ref)})},_docImageCache:new Map(),_docImageLastError:''};
 vm.createContext(g);vm.runInContext('var _docImageLastError="";'+html.slice(fs2,fe)+';this.get=fetchDocImageDataUrl;',g);
 const url=await g.get(r.refId);
 assert.equal(url,'data:application/pdf;base64,'+Buffer.alloc(1000000,7).toString('base64'));
 console.log('dcm-invitation-1mb-74: ok');
})().catch(e=>{console.error(e);process.exit(1)});
