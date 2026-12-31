import assert from 'node:assert';import fs from 'node:fs';import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
// Native dictionaries only: load every language file exactly as the browser does.
global.window=global;global.localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
global.document={querySelector:()=>null,querySelectorAll:()=>[]};
const LANGS=['en','id','es','pt','fr','de','it','nl','ru','ar','hi','bn','ur','tr','vi','th','ja','ko','zh-CN','ms'];
for(const code of LANGS){
  const src=fs.readFileSync(new URL('../i18n/'+code+'.js',import.meta.url),'utf8');
  eval(src);
}
assert.ok(window.PTH_I18N,'PTH_I18N loaded');
const app=require('../app.js');
// Rebuild the full key inventory the same way extract tooling does.
const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const keys=new Set();const add=x=>{if(x)keys.add(x)};
Object.values(app.UIKEYS).forEach(add);app.CATS.forEach(add);Object.values(app.CATDESC).forEach(add);add('All');
for(const t of app.TOOLS){add(t.name);add(t.desc);add(t.cat);t.fields.forEach(f=>add(f.label))}
for(const m of src.matchAll(/\btrf?\('((?:[^'\\]|\\.)*)'/g))add(m[1].replace(/\\n/g,'\n').replace(/\\'/g,"'").replace(/\\\\/g,'\\'));
['encode','decode','add','remove','About','Privacy','Terms','Disclaimer','Cookie settings','Loading…','Language','Theme'].forEach(add);
const list=[...keys];
console.log('inventory keys:',list.length);
const MUST_DIFFER=['Explore All Tools','Human verification','I am human','Only necessary','Loan Calculator','Monthly payment, total interest and payoff cost.','Loan amount','Recent results','Related tools','Drag & drop files here'];
for(const code of LANGS){
  const d=window.PTH_I18N[code];
  assert.ok(d,code+' dictionary exists');
  assert.equal(Object.keys(d).length,list.length,code+' key count');
  for(const k of list){
    assert.ok(k in d,code+' missing key: '+k);
    assert.ok(typeof d[k]==='string'&&d[k].trim(),code+' empty: '+k);
    assert.deepEqual((d[k].match(/\{\d+\}/g)||[]).sort(),(k.match(/\{\d+\}/g)||[]).sort(),code+' placeholders: '+k);
    assert.equal(d[k].split('\n').length,k.split('\n').length,code+' newlines: '+k);
  }
  if(code!=='en'){
    const diff=list.filter(k=>d[k]!==k).length;
    assert.ok(diff/list.length>=0.88,code+' only '+diff+'/'+list.length+' translated');
    for(const k of MUST_DIFFER)assert.notEqual(d[k],k,code+' must translate: '+k);
    console.log(code,'OK',diff+'/'+list.length,'values differ from English');
  }else console.log('en OK (source dictionary)');
}
// No Google Translate anywhere in shipped code/config.
for(const f of ['../app.js','../index.html','../styles.css','../vercel.json']){
  const c=fs.readFileSync(new URL(f,import.meta.url),'utf8');
  assert.ok(!/translate\.google|goog-te|googleTranslate|skiptranslate|__gt/.test(c),f+' must not reference Google Translate');
}
console.log('no Google Translate references');
// Runtime behaviour per language: UI, tool name/desc/field, result labels, errors.
const loan=app.TOOLS.find(t=>t.id==='loan-calculator');
for(const code of LANGS){
  app.setLangForTest(code);
  const out=loan.run({p:10000,r:0,y:1});
  assert.ok(out.split('\n').length===3&&/[:：]/.test(out),code+' loan result shape: '+out);
  if(code!=='en'){
    assert.notEqual(app.tr('Explore All Tools'),'Explore All Tools',code+' UI');
    assert.ok(!out.startsWith('Monthly payment:'),code+' result labels localized: '+out.split('\n')[0]);
    assert.throws(()=>loan.run({p:-1,r:0,y:1}),e=>!/must be at least/.test(e.message),code+' error localized');
  }
}
app.setLangForTest('en');
assert.ok(loan.run({p:10000,r:0,y:1}).startsWith('Monthly payment: $833.33'));
console.log('runtime per-language UI/result/error checks OK for 20 languages');
console.log('I18N: PASS');
