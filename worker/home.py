# Run over SSH, with no network listener or persistent server process.
import json, os, re, sqlite3, subprocess, sys, tempfile
from pathlib import Path
req=json.load(sys.stdin)
data=Path(req['data'])
music=Path(req['music']).resolve()
tv=data/'plugins/chords/storage/tv'
cache=data.parent/'chords-analysis'
db=sqlite3.connect((data/'navidrome.db').as_uri()+'?mode=ro',uri=True)

op=req['op']
key=req.get('id')
if op=='playing':
    logs=subprocess.check_output(['docker','logs','--since',req['since'],'--tail','2000','navidrome'],stderr=subprocess.STDOUT,text=True,errors='replace')
    for line in reversed(logs.splitlines()):
        if 'msg="Now Playing"' not in line or 'player="Chora ' not in line: continue
        fields=dict(re.findall(r'(artist|title)="([^"]*)"',line))
        matches=db.execute('select id from media_file where artist=? and title=? and library_id=1',(fields.get('artist'),fields.get('title'))).fetchall()
        if len(matches)==1: print(matches[0][0])
        break
    sys.exit()
if not re.fullmatch('[a-zA-Z0-9_-]{1,128}',key): raise ValueError('Invalid track ID')
artist,title,name,duration,lyrics=db.execute('select artist,title,path,duration,lyrics from media_file where id=? and library_id=1',(key,)).fetchone()
path=(music/name).resolve()
if not (music in path.parents and path.is_file() and path.stat().st_size<=104857600 and 0<duration<=900): raise ValueError('Unsupported recording')
stamp=[path.stat().st_size,str(path.stat().st_mtime_ns)]
chart=tv/(key+'.json')
result=cache/(key+'.json')
def save(dst,obj):
    with tempfile.NamedTemporaryFile(dir=dst.parent,delete=False) as out:
        out.write(json.dumps(obj,ensure_ascii=False).encode())
    os.replace(out.name,dst)
if op=='info':
    saved=json.loads(result.read_text()) if result.exists() else {}
    sets=json.loads(lyrics or '[]') or []
    print(json.dumps(dict(id=key,title=title,artist=artist,duration=duration,stamp=stamp,exists=chart.exists(),segments=saved.get('segments') if saved.get('stamp')==stamp else None,lyrics=sets)))
elif op=='audio':
    import shutil
    with path.open('rb') as f: shutil.copyfileobj(f,sys.stdout.buffer)
elif op=='save':
    if req['stamp']!=stamp: raise ValueError('Recording changed')
    cache.mkdir(mode=0o700,exist_ok=True)
    if not result.exists() or json.loads(result.read_text()).get('stamp')!=stamp:
        save(result,dict(stamp=stamp,segments=req['segments']))
    if req.get('chart'):
        c=req['chart']
        assert c['artist']==artist and c['title']==title and c['srt'] and len(json.dumps(c,ensure_ascii=False).encode())<262144
        if chart.exists() and not (req.get('upgrade') and json.loads(chart.read_text()).get('mode')=='worker-chords'): raise ValueError('Existing chart protected')
        save(chart,c)
