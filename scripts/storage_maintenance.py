#!/usr/bin/env python3
"""Inventory only by default. Never reads database/configuration contents into logs."""
import datetime, json, os, re, subprocess
from pathlib import Path
BASE=Path('/home/client')
def command(*args):return subprocess.check_output(args,text=True).strip()
def size(path):
 try:return int(command('du','-sx','-B1','--',str(path)).split()[0])
 except subprocess.CalledProcessError:return None
def inspect(kind,ids):
 result=[]
 for i in range(0,len(ids),50):result.extend(json.loads(command('docker',kind,'inspect',*ids[i:i+50])))
 return result

def inventory(measure=False):
 measure_size=size if measure else lambda p:None
 current=(BASE/'gopark-current').resolve(strict=True)
 containers=inspect('container',command('docker','ps','-aq').split())
 images=inspect('image',command('docker','image','ls','-aq','--no-trunc').split())
 # docker image ls repeats IDs when an image has multiple tags.
 images=list({im['Id']:im for im in images}.values())
 mounts=sorted({m['Source'] for c in containers for m in c.get('Mounts',[]) if m['Type']=='bind'})
 backups=[]
 for p in sorted((BASE/'backups').iterdir()):
  if p.is_symlink() or not p.is_dir():continue
  files=sorted(f.name for f in p.iterdir() if f.is_file())
  backups.append({'name':p.name,'mtime':p.stat().st_mtime,'bytes':measure_size(p),'files':files,'full':all((p/f).is_file() for f in ['database.sql.gz','configuration.tgz'])})
 backups.sort(key=lambda b:b['mtime'],reverse=True)
 releases=[]
 for p in sorted((BASE/'gopark-releases').iterdir()):
  if p.is_symlink() or not p.is_dir() or not re.fullmatch('[0-9a-f]{40}',p.name):continue
  releases.append({'sha':p.name,'mtime':p.stat().st_mtime,'bytes':measure_size(p),'current':p==current})
 fs=os.statvfs(BASE)
 return {'observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'current':str(current),'currentSha':(BASE/'gopark-current-sha').read_text().strip(),'disk':{'total':fs.f_blocks*fs.f_frsize,'free':fs.f_bavail*fs.f_frsize},'containers':[{'name':c['Name'],'image':c['Image'],'configuredImage':c['Config']['Image'],'running':c['State']['Running']} for c in containers],'bindMounts':mounts,'backups':backups,'releases':releases,'images':[{'id':im['Id'],'tags':im.get('RepoTags') or [],'created':im['Created'],'bytes':im['Size']} for im in images],'directories':{str(p):measure_size(p) for p in [BASE/'backups',BASE/'gopark-releases',BASE/'gopark',Path('/var/lib/docker'),Path('/var/log'),Path('/tmp')]}}
def save_manifest(data,path):
 fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_TRUNC|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,'w') as f:os.fchmod(f.fileno(),0o600);json.dump(data,f)
if __name__=='__main__':
 from collections import Counter
 data=inventory()
 save_manifest(data,BASE/'.gopark-storage-inventory.json')
 summary={'diskGiB':{k:str(round(v/1024**3,2)) for k,v in data['disk'].items()},'backupCount':str(len(data['backups'])),'latestBackups':[{k:str(b[k]) for k in ['name','mtime','full']} for b in data['backups'][:5]],'releaseCount':str(len(data['releases'])),'containers':data['containers'],'bindMounts':data['bindMounts'],'imageCount':str(len(data['images'])),'imageRepositories':{k:str(v) for k,v in Counter(t.rsplit(':',1)[0] for im in data['images'] for t in im['tags']).items()}}
 print('STORAGE_SUMMARY '+json.dumps(summary))
