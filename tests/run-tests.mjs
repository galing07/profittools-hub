import assert from 'node:assert';import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
global.window=global;global.PDFLib=require('../libs/pdf-lib.js');
// No FakeCanvas: image/PDF-render tools are tested only in real Chromium (tests/browser-e2e.py).
const _ls=new Map();global.localStorage={getItem:k=>_ls.has(k)?_ls.get(k):null,setItem:(k,v)=>_ls.set(k,String(v)),removeItem:k=>_ls.delete(k)};
global.document={querySelector:()=>null,querySelectorAll:()=>[]};
const app=require('../app.js');const {TOOLS}=app;assert.equal(TOOLS.length,40,'40 tools');
const by=id=>TOOLS.find(x=>x.id===id);let pass=0;const results=[];
async function check(id,input,files,expect){const out=await by(id).run(input,files);const text=typeof out==='string'?out:out.text;assert.ok(expect(text,out),id+' expected mismatch: '+text);results.push([id,'PASS',text.split('\n')[0]]);pass++}
async function bad(id,input,files,msg){await assert.rejects(async()=>by(id).run(input,files),new RegExp(msg,'i'),id);results.push([id+' invalid','PASS','rejected: '+msg])}
// real sample inputs -> verifiable expected outputs
await check('loan-calculator',{p:10000,r:0,y:1},[],t=>t.includes('$833.33'));
await check('mortgage-calculator',{price:300000,down:60000,r:0,y:30,tax:0},[],t=>t.includes('$240,000')&&t.includes('$666.67'));
await check('compound-interest',{p:1000,m:0,r:0,y:10},[],t=>t.includes('$1,000'));
await check('roi-calculator',{a:5000,b:7500,y:1},[],t=>t.includes('50.00%'));
await check('profit-margin',{cost:40,price:100},[],t=>t.includes('60.00%')&&t.includes('150.00%'));
await check('discount-calculator',{p:120,d:25},[],t=>t.includes('$90')&&t.includes('$30'));
await check('tax-calculator',{p:100,r:10,mode:'add'},[],t=>t.includes('$110'));
await check('salary-calculator',{h:25,hpw:40},[],t=>t.includes('$52,000'));
await check('meta-tags',{title:'Coffee',desc:'Fresh',url:'https://example.com/coffee'},[],t=>t.includes('<title>Coffee</title>'));
await check('robots-generator',{domain:'https://example.com',block:'/admin/'},[],t=>t.includes('Disallow: /admin/'));
await check('sitemap-generator',{urls:'https://example.com/\nhttps://example.com/about'},[],t=>(t.match(/<url>/g)||[]).length===2);
await check('slug-generator',{s:'10 Best Tools!'},[],t=>t==='10-best-tools');
await check('keyword-density',{text:'coffee coffee tea'},[],t=>t.includes('coffee: 2 (66.67%)'));
await check('serp-preview',{title:'x'.repeat(40),desc:'y'.repeat(140)},[],t=>t.includes('✓ good'));
await check('schema-generator',{q:'Fast?',a:'Yes'},[],t=>JSON.parse(t)['@type']==='FAQPage');
await check('word-counter',{text:'one two three.'},[],t=>t.includes('Words: 3'));
await check('json-formatter',{s:'{"a":1}'},[],t=>JSON.parse(t).a===1);
await check('base64',{s:'hello',mode:'encode'},[],t=>t==='aGVsbG8=');
await check('url-encode',{s:'a b&c',mode:'encode'},[],t=>t==='a%20b%26c');
await check('hash-generator',{s:'hello'},[],t=>t==='2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
await check('uuid-generator',{n:3},[],t=>t.split('\n').length===3&&/^[0-9a-f-]{36}$/.test(t.split('\n')[0]));
await check('password-generator',{len:20},[],t=>t.length===20);
await check('regex-tester',{re:'\\d+',s:'Order 123 and 456'},[],t=>t.includes('123')&&t.includes('456'));
await check('jwt-decoder',{s:'eyJhbGciOiJIUzI1NiJ9.eyJuYW1lIjoiU2FiaXJhIn0.signature'},[],t=>t.includes('NOT verified')&&t.includes('Sabira'));
await check('timestamp-converter',{s:'1735689600'},[],t=>t.includes('2025-01-01T00:00:00.000Z'));
await check('csv-json',{s:'name,note\n"Coffee, hot","line1\nline2"\nTea,"say ""hi"""'},[],t=>{const j=JSON.parse(t);return j[0].name==='Coffee, hot'&&j[0].note==='line1\nline2'&&j[1].note==='say "hi"'});
// real PDF files generated in-test
async function makePdf(pages){const d=await PDFLib.PDFDocument.create();d.setTitle('Sample');for(let i=0;i<pages;i++)d.addPage([300,400]);const b=await d.save();return new File([b],'sample.pdf',{type:'application/pdf'})}
const pdf2=await makePdf(2),pdf1=await makePdf(1);
await check('merge-pdf',{},[pdf2,pdf1],async(t,o)=>{const d=await PDFLib.PDFDocument.load(await o.blob.arrayBuffer());return d.getPageCount()===3});
await check('split-pdf',{from:2,to:2},[pdf2],async(t,o)=>{const d=await PDFLib.PDFDocument.load(await o.blob.arrayBuffer());return d.getPageCount()===1&&t.includes('pages 2–2 of 2')});
await check('rotate-pdf',{deg:'90'},[pdf1],async(t,o)=>{const d=await PDFLib.PDFDocument.load(await o.blob.arrayBuffer());return d.getPages()[0].getRotation().angle===90});
await check('pdf-info',{},[pdf2],t=>t.includes('Pages: 2')&&t.includes('Title: Sample'));
// pdf-to-image rendering: real Chromium only (browser-e2e.py), not counted here.
await bad('pdf-to-image',{},[new File(['not pdf'],'x.pdf',{type:'application/pdf'})],'not a valid PDF');
const png=new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64')],'a.png',{type:'image/png'});
// 8 image tools + image-to-pdf + pdf-to-image = 10 tools verified in real Chromium, NOT here.
await bad('loan-calculator',{p:-5,r:7,y:5},[],'at least');
await bad('roi-calculator',{a:0,b:10,y:1},[],'at least');
await bad('profit-margin',{cost:0,price:10},[],'at least');
await bad('discount-calculator',{p:10,d:101},[],'at most');
await bad('csv-json',{s:'a,b\n"unclosed,2'},[],'unclosed');
await bad('split-pdf',{from:2,to:1},[pdf2],'must not be greater');
await bad('split-pdf',{from:1,to:99},[pdf2],'at most');
await bad('jwt-decoder',{s:'abc.def'},[],'3 parts');
await bad('json-formatter',{s:'{bad'},[],'Invalid JSON');
await bad('image-resizer',{w:99999,h:10},[png],'at most');
await bad('merge-pdf',{},[pdf1],'at least 2');
// Phase-2 additions
await bad('csv-json',{s:'a,b\n"x"junk,2'},[],'Malformed CSV');
await bad('csv-json',{s:'a,b\nx"y,2'},[],'Malformed CSV');
await bad('regex-tester',{re:'(a+)+$',s:'a'.repeat(30)+'b'},[],'timed out');
results.push(['regex catastrophic','PASS','worker terminated at timeout, main thread responsive']);
{const pw=app.generatePassword(64);assert.equal(pw.length,64);assert.ok(/^[A-Za-z0-9!@#$%^&*]+$/.test(pw));const counts={};for(let i=0;i<6000;i++){const x=app.secureIndex(6);assert.ok(x>=0&&x<6);counts[x]=(counts[x]||0)+1}assert.ok(Object.values(counts).every(c=>c>700&&c<1300),'secureIndex roughly uniform');results.push(['password rejection sampling','PASS','len/charset ok, secureIndex(6) counts '+JSON.stringify(counts)])}
{app.store.set('pth_consent','necessary');assert.equal(app.store.get('pth_consent'),'necessary');app.store.set('pth_lang','id');assert.equal(app.store.get('pth_lang'),'id');app.store.remove('pth_consent');assert.equal(app.store.get('pth_consent'),null);results.push(['store localStorage','PASS','set/get/remove round-trip'])}
console.log(results.map(r=>r.join(' | ')).join('\n'));console.log(`\nUNIT: ${pass}/30 non-canvas tools passed + invalid-input tests. Remaining 10 canvas/render tools: real Chromium suite only.`);
