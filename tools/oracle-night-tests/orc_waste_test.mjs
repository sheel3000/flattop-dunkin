// Waste step on made-up answers, in a local PGlite database. Needs @electric-sql/pglite on the module path:  node orc_waste_test.mjs
import { PGlite } from '@electric-sql/pglite'; import fs from 'fs';
const D=new URL('../../supabase/',import.meta.url).pathname, rd=f=>fs.readFileSync(D+f,'utf8'), fn=(f,n)=>{const s=rd(f),i=s.indexOf('create or replace function public.'+n+'('); return s.slice(i, s.indexOf('$$;',i)+3);};
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create function auth.uid() returns uuid language sql as 'select null::uuid'; create table members(user_id uuid);
create table raw_pulls(id bigint generated always as identity primary key, site text, what text, body jsonb, pulled_at timestamptz default now());
create table orc_locations(location_id text, name text, location_code text); insert into orc_locations values ('111','DD300001','300001'),('222','DD300002','300002'),('333','DD300003','300003');
create function night_call(text, jsonb, integer default 1) returns bigint language sql as 'select 7::bigint';`);
await db.exec(fn('migrations/20261231181500_orc_rows_and_dcp_items.sql','orc_num')); await db.exec(rd('migrations/20270101240000_orc_night.sql')); await db.exec(rd('pending/orc_waste.sql')); await db.exec(rd('pending/orc_waste.sql'));
const sent=(loc,a,b,sys='')=>JSON.stringify({businessDateSelection:{selectionValues:[[b&&b!==a?a+'*'+b:a]],selectionValueTypes:[2],selectionSystemTypes:[sys]},locationSelection:{locationIdList:[[loc]]}});
const node=(n,c,d,ch,x={})=>({attr:{'col-0':n,'col-1':String(c),'col-2':String(d),...x},...(ch?{children:ch}:{})});
const rep=(H,raw)=>JSON.stringify({reportName:'X_MainRpt',topicReport:[{typeProperty:'table',name:'mainframe',data:{tableHeader:H,rawData:raw}}]});
const H={'col-0':'Menu Item','col-1':'Waste Count','col-2':'Waste Amount'}, none='{"reportMsg":"No information is available for the selected range","code":"QE020"}';
const good=[node('Total',5,-9.5,[node('Bakery',4,-7.5,[node('Donut A',3,-4.5),node('Donut B',1,-3)]),node('Drinks',1,-2,[node('Coffee',1,-2)])])];
const T=[['111','2026-12-30',null,rep(H,good)],['222','2026-12-30',null,none],['All','2026-12-01','2026-12-31',rep(H,good)],['333','2026-12-30',null,rep({...H,'col-3':'Employee'},good)],
 ['333','2026-12-29',null,rep({'col-0':'Menu Item','col-1':'Things','col-2':'Waste Amount'},good)],['333','2026-12-28',null,rep(H,[node('Total',9,-9.5,good[0].children)])],['111','2027-12-31',null,rep(H,good)],['999','2026-12-30',null,rep(H,good)]];
const put=async(ts,what='orc_waste')=>db.query(`insert into raw_pulls(site,what,body) values ('oracle',$1,$2)`,[what,JSON.stringify({texts:ts.map(([l,a,b,t])=>({sent:sent(l,a,b),text:t}))})]);
await put(T); await db.query(`insert into raw_pulls(site,what,body) values ('oracle','orc_waste',$1)`,[JSON.stringify({texts:[{sent:sent('All','2026-12-30',null,'MostRecentOperations'),text:rep(H,good)}]})]);
const q=async s=>(await db.query(s)).rows; let bad=0; const is=(n,x,y)=>{const o=JSON.stringify(x)===JSON.stringify(y); if(!o)bad++; console.log(o?'ok  ':'BAD ',n,o?'':JSON.stringify(x)+' wanted '+JSON.stringify(y));};
const r=(await q('select orc_waste_refresh() r'))[0].r; is('3 lines filed, 1 nothing recorded, 3 not read',[r.rows,r.nothing_recorded,r.not_read],[3,1,3]);
is('items, groups, dollars as plus',await q('select item, item_group g, count::float c, amount::float a from orc_waste order by item'),[{item:'Coffee',g:'Drinks',c:1,a:2},{item:'Donut A',g:'Bakery',c:3,a:4.5},{item:'Donut B',g:'Bakery',c:1,a:3}]);
is('employee answer not read, no employee column kept',[(await q("select note from orc_waste_read where location_code='300003' and day='2026-12-30'"))[0].note,(await q("select count(*)::int n from information_schema.columns where table_name like 'orc_waste%' and column_name ~ 'emp|user|who'"))[0].n],['split by employee: not read',0]);
is('unknown heading named',(await q("select note from orc_waste_read where day='2026-12-29'"))[0].note,'headings not understood: Menu Item | Things | Waste Amount');
is('lines that do not add up are left out',(await q("select answer, note from orc_waste_read where day='2026-12-28'"))[0],{answer:'not read',note:"the lines do not add up to Oracle's total"});
is('all stores only in the log',(await q("select answer, count::float c, amount::float a from orc_waste_read where location_code='all'"))[0],{answer:'rows',c:5,a:9.5});
is('unfinished day, unknown store and the page\'s own question left alone',(await q('select count(*)::int n from orc_waste_read'))[0].n,6);
is('again: nothing new',(await q('select orc_waste_refresh() r'))[0].r.rows,0);
await put([['222','2026-12-30',null,rep(H,[node('Total',3,-6,[node('Bakery',3,-6,[node('Donut A',3,-6,[node('Each',2,-4),node('Dozen',1,-2)])])])])]]);
await q('select orc_waste_refresh(false, 2)'); is('price level under the item',await q("select item, price_level p, count::float c from orc_waste where location_code='300002' order by p"),[{item:'Donut A',p:'Dozen',c:1},{item:'Donut A',p:'Each',c:2}]);
is('reason kept when Oracle has one',await (async()=>{await put([['333','2026-12-27',null,rep({...H,'col-3':'Waste Reason'},[node('Total',1,-1,[node('Donut A',1,-1,null,{'col-3':'Dropped'})])])]]);await q('select orc_waste_refresh()');return (await q("select reason from orc_waste where day='2026-12-27'"))[0].reason;})(),'Dropped');
is('plan: 30 stores = 3 looks',(await q("select orc_waste_plan('2026-12-30','2026-12-30',(select array_agg(g::text) from generate_series(1,30) g)) n"))[0].n,3);
is('plan: all stores = 1 look, no locations',[(await q("select orc_waste_plan('2026-12-01','2026-12-31') n"))[0].n,(await q("select body->'ask_again' ? 'locations' l from orc_night_step order by seq desc limit 1"))[0].l],[1,false]);
for (const [n,s] of [['335 refused',"select orc_waste_plan('2026-12-30','2026-12-30',null,335)"],['32 days refused',"select orc_waste_plan('2026-11-30','2026-12-31')"],['not a look refused',`select orc_night_add('x','{"mode":"relogin","site":"oracle"}')`]]) { let e=''; try{await q(s)}catch(x){e=x.message} is(n,!!e,true); }
await q("select orc_night_plan('2026-12-31')"); await q("update orc_night_state set signed_in_at=now()"); is('the night goes first, hand looks behind it',[(await q("select orc_night_next(true) r"))[0].r.seq,(await q("select count(*)::int n from orc_night_step where seq>=100"))[0].n],[1,4]);
console.log(bad?bad+' BAD':'all good');
