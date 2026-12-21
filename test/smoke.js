const TRA=require('../public/engine.js'),XLSX=require('xlsx'),fs=require('fs');
const wb=XLSX.read(fs.readFileSync(__dirname+'/../public/sample/hackathon_raw_test_data.xlsx'));
const tables=wb.SheetNames.map(n=>({name:n,rows:XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null})}));
const ing=TRA.ingest(tables);
for(const t of ing.tests){const f=TRA.analyze(t,ing.notes);console.log('\n#####',f.test_id,f.decision,'|',f.rationale,'| alpha',f.alpha,f.start,f.end,f.nDays,'rows',f.nRaw,f.nUsed);
 f.comps.forEach(c=>console.log(c.variant,JSON.stringify(c.primary),'adj',c.pAdj,JSON.stringify(c.power),'\n sec',c.secondary.map(s=>[s.key,s.lift,s.p,s.lo,s.hi]).join(' ; '),'\n trend',JSON.stringify(c.trend),'matched',JSON.stringify(c.matched)));
 console.log('srm',JSON.stringify(f.srm));f.flags.forEach(x=>console.log(' -',x.severity,x.title,'::',x.detail.slice(0,230)));
 console.log(JSON.stringify(f.narrative,null,1)); const ch=TRA.charts(f);console.log(Object.keys(ch)); TRA.buildReport(f);}
