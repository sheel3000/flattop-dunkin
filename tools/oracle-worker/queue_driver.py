#!/usr/bin/env python3
# One worker for every Oracle reading, so there is only ever ONE request at a time. It reads queue.json before each look (first
# unfinished task first), so the order can be changed while it runs. Stops at the first sign of trouble. Nothing is written on Oracle.
#   {"t":"days","dates":[...]}                       one all-stores answer per business day (Speed of Service, quick service, main part)
#   {"t":"quarters","date":"YYYY-MM-DD","locs":[..]} one answer per store for that day (Service Performance, quick service, hour part)
#   {"t":"parts","date":"A..B","span":"star","type":2,"only":[..],"locs":[..],"keep":"orc_parts_YYYY_MM"} a whole month per store (Daily Operations parts)
#   {"t":"ranges","name":..,"report":2,"only":[..],"dates":["A..B",..],"keep":..} all stores together for each range, one answer per part
#   {"t":"offers","dates":[...]}                     discounts by offer, all stores together, one answer per business day
#   {"t":"look","name":..,"body":{..}}               a one-off look; "not_before" (UTC) on any task makes it wait until then
import json, subprocess, sys, time, datetime, os
HERE = os.path.dirname(os.path.abspath(__file__)); CALL = os.path.join(HERE, '..', '..', 'call.sh')
P = lambda n: os.path.join(HERE, n)
BASE = "https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup="
def log(*a):
    s = datetime.datetime.utcnow().strftime('%H:%M:%S ') + ' '.join(str(x) for x in a)
    print(s, flush=True); open(P('log.txt'), 'a').write(s + '\n')
def call(body, out):
    subprocess.run([CALL, json.dumps(body), P(out)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=200)
    try: return json.load(open(P(out)))
    except Exception as e: return {'error': 'unreadable answer: ' + str(e)[:80]}
def login_age():
    try: return time.time() - float(open(P('login_at.txt')).read().strip())
    except Exception: return 1e9
def relogin():
    now = time.time(); past = [t for t in load('signins.json', []) if now - t < 1800]
    if past and now - max(past) < 960: log('STOP: a sign-in was wanted %d s after the last one; never before 16 minutes' % (now - max(past))); return 'stop'
    if len(past) >= 2: log('STOP: that would be sign-in number %d within 30 minutes' % (len(past) + 1)); return 'stop'
    json.dump(past + [now], open(P('signins.json'), 'w'))
    j = call({"mode": "relogin", "site": "oracle"}, 'relogin.json'); a = j.get('after') or {}
    if j.get('busy'): log('sign-in: Oracle is busy (someone else is reading)'); return 'busy'
    ok = a.get('status') == 'AUTHENTICATED' and a.get('flow_status') == 'SUCCESS' and not j.get('error')
    log('sign-in again:', j.get('started'), a.get('status'), a.get('flow_status'), 'ok' if ok else 'NOT OK: step %s, error %s, said %s' % (a.get('flow_step'), a.get('error'), str(j.get('error'))[:200]))
    if ok: open(P('login_at.txt'), 'w').write(str(time.time()))
    return ok
def load(n, d):
    try: return json.load(open(P(n)))
    except Exception: return d
def next_look(done, qdone, size, ldone={}):
    now = datetime.datetime.utcnow().isoformat(timespec='seconds')
    pdone = load('pdone.json', {})
    for task in load('queue.json', []):
        if task.get('not_before') and now < task['not_before']: continue      # e.g. a month asked by Oracle's name "Last Month" only once that month is over
        if task.get('t') == 'look' and task['name'] not in ldone: return 'look', [task['name']], task['body']
        if task.get('t') == 'offers':                                      # chain-wide discounts by offer, one all-stores answer per business day
            od = load('odone.json', {}); todo = [d for d in task['dates'] if d not in od]
            if todo:
                ask = todo[:size.get('offers', 5)]
                return 'offers', ask, {"mode": "explore", "site": "oracle", "save": True, "keep": "orc_offers", "urls": [BASE + "30"], "values": ["reports/generate"], "settle": 20000,
                                       "ask_again": {"dates": ask, "only": ["DiscountsReport_MainRpt"], "type": 1, "system": "", "pause": 2500, "margin": 1.2}}
        if task.get('t') == 'ranges':                                      # all stores together for a whole month (a range of up to 31 days), one answer per part
            rd = load('rdone.json', {}); todo = [d for d in task['dates'] if task['name'] + ' ' + d not in rd]
            if todo:
                ask = todo[:task.get('per') or size.get('ranges', 1)]
                return 'ranges', [task['name'] + ' ' + d for d in ask], {"mode": "explore", "site": "oracle", "save": True, "keep": task['keep'], "urls": [BASE + str(task['report'])], "values": ["reports/generate"], "settle": 3000,
                                       "ask_again": {"dates": ask, "only": task['only'], "type": 2, "system": "", "span": "star", "partial": True, "pause": 2500, "margin": 1.2, "max": 12}}
        if task.get('t') == 'parts':
            todo = [l for l in task['locs'] if task['name'] + ' ' + l not in pdone]
            if todo:
                ask = todo[:size.get('parts', 8)]
                return 'parts', [task['name'] + ' ' + l for l in ask], {"mode": "explore", "site": "oracle", "save": True, "keep": task['keep'], "urls": [BASE + str(task['report'])], "values": ["reports/generate"], "settle": 3000,
                                     "ask_again": dict({"dates": [task['date']], "only": task['only'], "type": task.get('type', 3), "system": task.get('system', ''), "locations": ask, "each_location": True, "partial": True, "pause": 1500, "margin": 1.2, "max": 12}, **({"span": task['span']} if task.get('span') else {}))}
        if task.get('t') == 'days':
            todo = [d for d in task['dates'] if d not in done]
            if todo:
                ask = todo[:size['days']]
                return 'days', ask, {"mode": "explore", "site": "oracle", "save": True, "keep": "orc_storeday", "urls": [BASE + "506"], "values": ["reports/generate"], "settle": 3000,
                                     "ask_again": {"dates": ask, "only": ["MainRpt"], "type": 1, "system": "", "pause": 2500, "margin": 1.2}}
        if task.get('t') == 'quarters':
            todo = [l for l in task['locs'] if task['date'] + ' ' + l not in qdone]
            if todo:
                ask = todo[:size['quarters']]
                return 'quarters', [task['date'] + ' ' + l for l in ask], {"mode": "explore", "site": "oracle", "save": True, "keep": "orc_quarters", "urls": [BASE + "81"], "values": ["reports/generate"], "settle": 3000,
                                     "ask_again": {"dates": [task['date']], "only": ["HourRpt"], "type": 1, "system": "", "locations": ask, "each_location": True, "partial": True, "pause": 2000, "margin": 1.2}}
    return None, None, None
def main():
    done = load('done.json', {}); qdone = load('qdone.json', {}); ldone = load('ldone.json', {}); size = {'days': 4, 'quarters': 12, 'parts': 8, 'offers': 5}; empty = fails = 0; fresh = False
    while True:
        held = False
        while os.path.exists(P('hold')):
            if not held: log('holding'); open(P('holding'), 'w').write('1'); held = True
            time.sleep(2)
        if held: log('going on'); os.remove(P('holding')); time.sleep(3)
        kind, ask, body = next_look(done, qdone, size, ldone)
        if not kind: log('queue finished'); return 0
        age = login_age()
        if age > 700:
            # The session ends about 14.5 minutes after a real sign-in, and asking Kernel to sign in while it is still alive does
            # nothing. So no look starts after 11.7 minutes; the worker waits until the old session is surely over, then signs in.
            if age < 960: log('waiting %d s for the old session to end' % (960 - age)); time.sleep(960 - age)
            ok = relogin()
            if ok == 'busy': time.sleep(30); continue
            if ok == 'stop': return 9
            if not ok: log('STOP: could not sign in again'); return 2
            fresh = True; time.sleep(4)
            kind, ask, body = next_look(done, qdone, size, ldone)      # the queue may have changed during the wait: choose again
            if not kind: log('queue finished'); return 0
        t0 = time.time(); j = call(body, 'look.json'); took = round(time.time() - t0)
        if j.get('busy'): log('Oracle is busy (someone else is reading): waiting'); time.sleep(30); continue
        if j.get('error'):
            fails += 1; log('look answered an error:', str(j.get('error'))[:120], '(%ds)' % took)
            if fails >= 2: log('STOP: two errors in a row'); return 3
            # A look that failed or ran out of time is NOT a sign-out: the sign-in clock is kept, and no sign-in follows. (Until
            # Jan 1, 07:31 UTC this line reset the clock, so every timed-out look was followed by a sign-in: four in 14 minutes.)
            # Oracle may still be working on the question of the look that was cut. Asking again at once once brought back a wrong
            # answer (August 2025 payments, about 1.8 times too high), so nothing is asked for five minutes.
            log('nothing for 5 minutes, so that Oracle is never asked again while it still works on the cut question'); time.sleep(300); continue
        if j.get('stopped') and kind != 'look':
            log('look stopped:', j.get('stopped'))
            if 'password' in str(j.get('stopped')):
                log('STOP: the site asked for a password (signed out or locked). Not tried again: a person must look.'); return 4
            log('STOP: unexpected stop'); return 5
        if kind == 'look':
            r = j.get('result') or {}; ag = ((j.get('did') or r.get('did') or {}).get('again')) or {}
            json.dump(j, open(P('t_' + ask[0] + '.json'), 'w')); ldone[ask[0]] = datetime.datetime.utcnow().isoformat(timespec='seconds'); json.dump(ldone, open(P('ldone.json'), 'w'))
            stop = j.get('stopped') or r.get('stopped'); why = ag.get('stopped')
            log('look ' + ask[0] + ': kept', j.get('kept'), 'again', ag.get('done'), 'stopped', stop or why, '(%ds)' % took)
            if stop and 'password' in str(stop): del ldone[ask[0]]; json.dump(ldone, open(P('ldone.json'), 'w')); log('STOP: the site asked for a password (signed out or locked). Not tried again: a person must look.'); return 4
            if why and 'out of time' not in str(why):
                if ': 401' in str(why) and login_age() > 600: del ldone[ask[0]]; json.dump(ldone, open(P('ldone.json'), 'w')); log('the session ended in the middle (%d s old): nothing until minute 16' % login_age()); time.sleep(max(5, 965 - login_age()))
                else: log('STOP: Oracle answered', why); return 7
            fresh = False; time.sleep(6); continue
        ag = (j.get('did') or {}).get('again') or {}; got = ag.get('done') or []; why = ag.get('stopped')
        chars = [t.get('chars', 0) for t in j.get('texts') or []]
        log(kind + ': asked', len(ask), 'done', len(got), 'seen', ag.get('seen'), 'chosen', ag.get('chosen'), 'stopped', why, 'texts', len(chars), 'smallest', min(chars) if chars else None, '(%ds)' % took)
        if not str(j.get('kept') or '').startswith('orc_'): log('STOP: not kept:', j.get('kept')); return 6
        now = datetime.datetime.utcnow().isoformat(timespec='seconds')
        if kind == 'days':
            for d in got: done[d] = now
            json.dump(done, open(P('done.json'), 'w'))
        elif kind == 'offers':
            od = load('odone.json', {})
            for d in got: od[d] = now
            json.dump(od, open(P('odone.json'), 'w'))
        elif kind == 'ranges':
            rd = load('rdone.json', {}); tname = ask[0].split(' ')[0]
            for d in got: rd[tname + ' ' + d] = now
            json.dump(rd, open(P('rdone.json'), 'w'))
        elif kind == 'parts':
            pd = load('pdone.json', {}); tname = ask[0].rsplit(' ', 1)[0]
            for d in got: pd[tname + ' ' + d.split(' ')[-1]] = now
            json.dump(pd, open(P('pdone.json'), 'w'))
        else:
            for d in got: qdone[d] = now
            json.dump(qdone, open(P('qdone.json'), 'w'))
        if why and 'out of time' not in str(why):
            if ': 401' in str(why) and login_age() > 600 and fails == 0:
                log('the session ended in the middle (it was %d s old): nothing until minute 16, then one sign-in' % login_age()); fails += 1
                time.sleep(max(5, 965 - login_age())); continue
            log('STOP: Oracle answered', why); return 7
        if not got:
            empty += 1
            if empty >= 2: log('STOP: two looks in a row with nothing done'); return 8
        else: empty = 0; fails = 0
        fresh = False
        cap = 8 if kind == 'days' else 24
        size[kind] = min(cap, len(ask) + (1 if kind == 'days' else 3)) if (len(got) == len(ask) and took < 100) else max(3, len(got) or 3)
        if kind == 'parts' and got: size[kind] = max(3, min(cap, len(got) + (2 if took < 95 else 0)))
        if kind == 'ranges': size[kind] = max(1, min(4, len(got) + (1 if took < 80 else 0)))
        time.sleep(6)
sys.exit(main())
