// The item load (report 315), on made-up stores and pieces, in a local PGlite database. Needs @electric-sql/pglite:  node orc_items_test.mjs
// Run it between 8:15 AM and 3:05 AM Central: outside those hours the load refuses to start (and the test says so).
import { PGlite } from '@electric-sql/pglite'; import fs from 'fs';
const D=new URL('../../supabase/migrations/',import.meta.url).pathname, rd=f=>fs.readFileSync(D+f,'utf8'), db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create function auth.uid() returns uuid language sql as 'select null::uuid'; create table members(user_id uuid);
create table calls(f text); create function night_call(f text, b jsonb, t integer default 1) returns bigint language sql as 'insert into calls values (f); select count(*) from calls';
create schema net; create table net.http_request_queue(id bigint, url text); create schema cron; create table cron.job(jobid serial, jobname text); create function cron.schedule(n text, s text, c text) returns bigint language sql as 'insert into cron.job(jobname) values (n) returning jobid::bigint'; create function cron.unschedule(j int) returns boolean language sql as 'delete from cron.job where jobid=j returning true';
create table raw_pulls(id bigint generated always as identity primary key, site text, what text, pulled_at timestamptz default now(), body jsonb); create table sup_reader(busy_until timestamptz); insert into sup_reader values (null);
create table sup_stores(code text); create table orc_locations(location_id text, name text, location_code text); create table sup_order_lines(location_code text, day date); create table orc_store_day(location_code text, day date, checks numeric);
insert into sup_stores values ('300001'),('300002'),('300003'),('309999'); insert into orc_locations select g::text,'DD',(300000+g)::text from generate_series(1,4) g;
insert into sup_order_lines select c, d::date from unnest(array['300001','300002']) c, generate_series(date '2026-07-05', date '2026-08-15','1 day') d union all select '300003', d::date from generate_series(date '2026-02-15', date '2026-03-28','1 day') d;
insert into orc_store_day select (300000+g)::text, d::date, 100 from generate_series(1,3) g, generate_series(date '2026-02-15', date '2026-08-15','1 day') d; insert into raw_pulls(site,what,body) values ('oracle','other','{}');`);
await db.exec(rd('20270101240000_orc_night.sql')); await db.exec(rd('20270102180000_orc_items_load.sql'));
const q=async s=>(await db.query(s)).rows, one=async s=>Object.values((await q(s))[0])[0]; let bad=0; const is=(n,x,y)=>{const o=JSON.stringify(x)===JSON.stringify(y); if(!o)bad++; console.log(o?'ok  ':'BAD ',n,o?'':JSON.stringify(x)+' wanted '+JSON.stringify(y));};
const W=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], row=(n,v,ch)=>({attr:{'col-0':n,...Object.fromEntries(v.map((x,i)=>['col-'+(i+1),x+'.0'])),'col-8':'0.0'},...(ch?{children:ch}:{})});
// the reader keeps only the first 1,500 characters of what was sent: cut here too
const ans=(loc,end,o={})=>({at:'x',sent:JSON.stringify({businessDateSelection:{selectionValues:[[end]],selectionSystemTypes:[o.sys??'']},locationSelection:{locationIdList:[[loc]]}}).slice(0,-1)+',"cut he',text:'{"reportId":13150,'+JSON.stringify({reportName:'m',topicReport:[{data:o.empty?{}:{tableHeader:Object.fromEntries((o.head??W).map((w,i)=>['col-'+(i+1),w])),rawData:[
  row('Donuts',[0,0,0,0,0,0,0],[row('1 Donut',o.v??[10,20,30,40,50,60,70],[row('5 AM - 10 AM',[1,1,1,1,1,1,1])])]),row('Bakery Modifier',[0,0,0,0,0,0,0],[row('Glazed',[1,0,0,0,0,0,2]),row('Cut in Half',[1,0,0,0,0,0,0]),row('Cut in Half',[2,0,0,0,0,0,0])]),row('Hot Coffee',[0,0,0,0,0,0,0],[row('Coffee',[89,80,70,60,50,40,28])])]}}]}).slice(1)});
const pull=(t,w='orc_wkitems')=>db.query("insert into raw_pulls(site,what,body) values ('oracle',$1,$2)",[w,JSON.stringify({texts:t})]);
const tick=()=>one('select orc_items_tick()'), plan=()=>q("select location_code c, week_ends[6]::text e, state s from orc_items_plan order by id"), steps=()=>q('select day::text d, seq, name, state, body from orc_night_step order by seq');
is('nothing is on after the migration',[await one('select count(*)::int from cron.job'),await one('select count(*)::int from orc_night_step'),await one('select count(*)::int from orc_items_plan')],[0,0,0]);
await db.exec("update sup_reader set busy_until=now()+interval '5 minutes'"); is('Supplyit being read: not started',(await one('select orc_items_start()')).did,'nothing'); await db.exec('update sup_reader set busy_until=null');
let r=await one('select orc_items_start()'); is('started: 3 stores Oracle knows, 2 stretches',[r.did,r.looks],['started',6]);
is('the stretches with donut orders come first',(await plan()).map(x=>x.c+' '+x.e.slice(5)),['300001 08-15','300002 08-15','300003 03-28','300003 08-15','300001 03-28','300002 03-28']);
is('twice is refused',(await one('select orc_items_start()')).did,'nothing');
r=await tick(); let s=await steps(); is('two looks in the line, one call',[r.did,s.length,(await q('select f from calls')).map(x=>x.f)],['asked',2,['oracle-night']]);
is('a look asks one store, six week ends, the main part only',[s[0].body.ask_again.locations,s[0].body.ask_again.dates,s[0].body.ask_again.only,s[0].body.keep],[['1'],['2026-07-11','2026-07-18','2026-07-25','2026-08-01','2026-08-08','2026-08-15'],['MenuItemQtyByWeekday_MainRpt'],'orc_wkitems']);
const E1=s[0].body.ask_again.dates, take=async()=>{ await db.exec("update orc_night_state set signed_in_at=now()-interval '1 minute', busy_until=null, quiet_until=null"); return one('select orc_night_next(true)'); };
let n=await take(); is('handed out through the night queue',[n.do,n.seq],['look',s[0].seq]);
is('while it is out: no second call',(await tick()).did,'waits');
await pull([ans('All','2027-01-01',{sys:'MostRecentOperations'}),...E1.map((e,i)=>ans('1',e,i===2?{v:[10,20,500,40,50,60,70]}:{}))]); await one(`select orc_night_done('${s[0].d}',${n.seq},true,'asked 6 done 6')`);
await tick(); is('filed and done; the page\'s own all-stores run is not filed',[(await plan())[0].s,await one('select count(*)::int from orc_items_week')],['done',6]);
is('the right day: Sunday Jul 5 has 10, Saturday Jul 11 has 70',await q("select day::text d, qty::int q from orc_items_day where item='1 Donut' and day in ('2026-07-05','2026-07-11') order by 1"),[{d:'2026-07-05',q:10},{d:'2026-07-11',q:70}]);
is('two items of one name are added; coffee is not kept; no row for none',[await one("select qty::int from orc_items_day where item='Cut in Half' and day='2026-07-05'"),await one("select count(*)::int from orc_items_day where item='Coffee'"),await one("select count(*)::int from orc_items_day where item='Glazed' and day='2026-07-06'")],[3,0,0]);
is('a day far above its checks is named',((await one('select orc_items_status()')).odd??[]).map(x=>x[1]),['2026-07-21']);
n=await take(); s=await steps(); await pull(E1.slice(0,5).map(e=>ans('2',e)).concat([ans('2',E1[5],{head:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']})])); await one(`select orc_night_done('${s[1].d}',${n.seq},true,'asked 6 done 6')`); await tick();
is('wrong headings are not filed and the look counts as failed',[(await plan())[1].s,await one("select count(*)::int from orc_items_week where location_code='300002'")],['failed',5]);
n=await take(); await one(`select orc_night_done('${s[1].d}',${n.seq},false,'out of time')`); r=await tick(); is('the second failed look ends it, the timer goes, the line is empty',[r.did,await one('select count(*)::int from cron.job'),(await steps()).filter(x=>x.state==='todo').length,(await plan()).filter(x=>x.s==='queued').length],['ended',0,0,0]);
r=await one('select orc_items_start()'); is('a person can start the rest; failed looks are not asked again',[r.did,r.looks],['started',3]);
await tick(); n=await take(); await one("update orc_items_load set until=now()-interval '1 second' returning 1"); r=await tick(); is('out of time with a look out: waits for it, adds nothing',[r.did,(await steps()).filter(x=>x.state==='todo').length],['waits',0]);
await one(`select orc_night_done('${s[1].d}',${n.seq},false,'x')`); r=await tick(); is('then it ends',[r.did,await one('select is_on from orc_items_load')],['ended',false]);
await one('select orc_items_start()'); await tick(); n=await take(); await one(`select orc_night_done('${s[1].d}',${n.seq},false,'signed out','password')`); r=await tick();
is('a sign-in page: over at once',[r.did,await one('select count(*)::int from cron.job'),(await steps()).filter(x=>x.state==='todo').length],['ended',0,0]);
await one('select 1 from orc_night_clear()'); is('and it does not start again, even after the night read was cleared',(await one('select orc_items_start()')).why.slice(0,22),'Oracle refused it befo');
console.log(bad?bad+' BAD':'all good'); process.exit(bad?1:0);
