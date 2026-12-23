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
# Maintenance never prunes volumes or stops/recreates containers.
def verify_backup(path):
 import gzip,tarfile
 if not path.is_dir() or path.is_symlink():raise RuntimeError('Backup is not a real directory')
 subprocess.run(['gzip','-t',str(path/'database.sql.gz')],check=True,stdout=subprocess.DEVNULL)
 subprocess.run(['gzip','-t',str(path/'configuration.tgz')],check=True,stdout=subprocess.DEVNULL)
 with gzip.open(path/'database.sql.gz','rb') as f:
  if b'PostgreSQL database dump' not in f.read(4096):raise RuntimeError('Backup is not a PostgreSQL dump')
 with tarfile.open(path/'configuration.tgz','r:gz') as archive:
  names=archive.getnames()
  if not any(n.removeprefix('./')=='.env' for n in names):raise RuntimeError('Configuration backup has no environment file')
  if not any(n.rstrip('/').lstrip('./')=='secrets' for n in names):raise RuntimeError('Configuration backup has no secrets directory')
  # Read every member to check gzip CRC and tar completeness without extracting secrets.
  for member in archive:
   if member.isfile():
    stream=archive.extractfile(member)
    while stream.read(1024*1024):pass

def own_image(ref):return '/' not in ref and ref.split(':',1)[0].startswith('gopark-')
def older_than_hour(value,now):
 return datetime.datetime.fromisoformat(re.sub(r'(\.\d{6})\d+',r'\1',value).replace('Z','+00:00')).timestamp()<now-3600

def backup_created_at(backup,stable_times=None):
 matches=re.findall(r'(20\d{6}T\d{6}Z)',backup['name'])
 if matches:return datetime.datetime.strptime(matches[-1],'%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc).timestamp()
 return (stable_times or {}).get(backup['name'],backup['mtime'])

def plan_cleanup(data,base=BASE,verify=True,now=None):
 import time
 now=time.time() if now is None else now
 backup_root=base/'backups';release_root=base/'gopark-releases'
 stable_times={};baseline=None
 snapshot=base/'.gopark-storage-inventory.json'
 if snapshot.is_file():
  original=json.loads(snapshot.read_text())
  if original['currentSha']==data['currentSha']:
   stable_times={b['name']:b['mtime'] for b in original['backups']}
   baseline=sorted((b for b in original['backups'] if b['full']),key=lambda b:backup_created_at(b,stable_times),reverse=True)[:2]
 full=sorted((b for b in data['backups'] if b['full']),key=lambda b:backup_created_at(b,stable_times),reverse=True)
 if len(full)<2:raise RuntimeError('Need two complete backups before cleanup')
 keep_backups=full[:2]
 if baseline and {b['name'] for b in baseline}!={b['name'] for b in keep_backups}:raise RuntimeError('Protected backup selection changed; refusing cleanup')
 if verify:
  for b in keep_backups:verify_backup(backup_root/b['name'])
 protected_dirs={Path(data['current']).resolve(),(base/'gopark').resolve()}
 protected_refs=set()
 for b in keep_backups:
  p=backup_root/b['name']
  previous=(p/'previous-directory')
  if previous.is_file():protected_dirs.add(Path(previous.read_text().strip()).resolve(strict=True))
  match=re.match(r'gopark-([0-9a-f]{40})-',b['name'])
  if match and (release_root/match[1]).is_dir():protected_dirs.add((release_root/match[1]).resolve())
  for name in ['api-image','worker-image','crm-web-image']:
   value=(p/name).read_text().strip()
   if not value or '\n' in value:raise RuntimeError('Invalid rollback image reference')
   protected_refs.add(value)
 for p in list(protected_dirs):
  if p.parent==release_root.resolve():
   if not p.is_dir():raise RuntimeError('Rollback source directory unavailable')
   file=p/'release-images.yml'
   if file.is_file():protected_refs.update(re.findall(r'^\s*image:\s*([\w:./@-]+)\s*$',file.read_text(),re.M))
 # Protect any source tree containing a live or stopped container bind mount.
 mounts=[Path(m).resolve() for m in data['bindMounts']]
 known_refs={t:im['id'] for im in data['images'] for t in im['tags']}
 known_ids={im['id'] for im in data['images']}
 missing=[ref for ref in protected_refs if ref not in known_refs and ref not in known_ids]
 if missing:raise RuntimeError('Rollback images unavailable; refusing cleanup')
 protected_ids={c['image'] for c in data['containers']}|{known_refs.get(ref,ref) for ref in protected_refs}
 remove_images=[]
 for im in data['images']:
  if im['id'] in protected_ids or not older_than_hour(im['created'],now):continue
  refs=[t for t in im['tags'] if own_image(t)]
  if refs:remove_images.append({'id':im['id'],'refs':refs})
 remove_releases=[];sensitive=[]
 for rel in data['releases']:
  p=release_root/rel['sha']
  # A held deploy lock excludes prepared/in-progress source releases. Directory
  # mtime can be recent solely because duplicate APK files were removed.
  if p.resolve() in protected_dirs:continue
  if any(m==p.resolve() or p.resolve() in m.parents or m in p.resolve().parents for m in mounts):continue
  # Old signing keys, configuration or uploads are needed data, not disposable source.
  guarded=[p/'secrets',p/'.env',p/'uploads',p/'media',p/'storage',p/'data',p/'apps/api/.env',p/'apps/api/uploads']
  key_dirs=[p,p/'apps/driver-app/android',p/'apps/driver-app/android/app',p/'apps/manager-app/android',p/'apps/manager-app/android/app']
  keys=[f for root in key_dirs if root.is_dir() for f in root.iterdir() if f.is_file() and (f.suffix in ['.jks','.keystore'] or f.name=='key.properties')]
  if any(x.exists() for x in guarded) or keys:sensitive.append(rel['sha']);continue
  remove_releases.append(rel)
 protected_shas={p.name for p in protected_dirs if p.parent==release_root.resolve()}
 remove_archives=[]
 for p in Path('/tmp').glob('gopark-release-*.tgz'):
  match=re.fullmatch(r'gopark-release-([0-9a-f]{40})\.tgz',p.name)
  if match and match[1] not in protected_shas and not p.is_symlink() and p.is_file() and p.stat().st_uid==os.geteuid() and p.stat().st_mtime<now-3600:remove_archives.append(str(p))
 return {'currentSha':data['currentSha'],'current':data['current'],'diskBefore':data['disk'],'keepBackups':[b['name'] for b in keep_backups],'protectedSourceDirectories':sorted(str(p) for p in protected_dirs),'protectedImageIds':sorted(protected_ids),'removeBackups':[b for b in data['backups'] if b['name'] not in {k['name'] for k in keep_backups}],'removeImages':remove_images,'removeReleases':remove_releases,'removeArchives':remove_archives,'sourcesWithPrivateFilesKept':sensitive,'looseBackupFiles':[p.name for p in backup_root.iterdir() if not p.is_dir() or p.is_symlink()],'removeLooseBackups':[{'name':p.name,'mtime':p.stat().st_mtime} for p in backup_root.iterdir() if p.is_file() and not p.is_symlink() and p.suffix in ['.gz','.tgz','.dump','.sql','.yml','.tsx','.html'] and p.stat().st_mtime<min(now-3600,backup_created_at(keep_backups[1],stable_times))]}

def plan_summary(plan):
 return {'keepBackups':plan['keepBackups'],'verifiedBackups':'2','oldBackupsToRemove':str(len(plan['removeBackups'])),'oldSourceDirectoriesToRemove':str(len(plan['removeReleases'])),'oldImageReferencesToRemove':str(sum(len(im['refs']) for im in plan['removeImages'])),'oldArchivesToRemove':str(len(plan['removeArchives'])),'sourceDirectoriesKept':plan['protectedSourceDirectories'],'privateSourceDirectoriesKept':plan['sourcesWithPrivateFilesKept'],'looseBackupFilesToRemove':str(len(plan['removeLooseBackups']))}

def health():
 import urllib.request
 with urllib.request.urlopen('http://127.0.0.1:3000/api/health',timeout=15) as response:data=json.load(response)
 if data.get('status')!='ok' or data.get('mode')!='prisma' or not data.get('redisQueueReady') or not data.get('productionStartupSafe'):raise RuntimeError('Application not healthy')
 return 'ok'

def privileged_remove_tree(path,root):
 # Explicitly authorized obsolete directories only. Never mount the backup root,
 # database volumes, current release, Docker socket or configuration in a helper.
 if root.resolve() not in {(BASE/'backups').resolve(),(BASE/'gopark-releases').resolve()} or path.is_symlink() or path.parent.resolve()!=root.resolve() or not path.is_dir():raise RuntimeError('Privileged cleanup escaped its obsolete directory')
 sudo=subprocess.run(['sudo','-n','rm','-rf','--',str(path)],stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
 if sudo.returncode==0:return
 if ',' in str(path):raise RuntimeError('Unsupported obsolete directory name')
 image=command('docker','container','inspect','--format','{{.Image}}','gopark-api')
 script="const fs=require('node:fs'),p=require('node:path');for(const name of fs.readdirSync('/obsolete'))fs.rmSync(p.join('/obsolete',name),{recursive:true,force:true});"
 subprocess.run(['docker','run','--rm','--pull=never','--network=none','--read-only','--user=0:0','--cap-drop=ALL','--cap-add=DAC_OVERRIDE','--cap-add=FOWNER','--security-opt=no-new-privileges','--pids-limit=64','--memory=128m','--mount',f'type=bind,src={path},dst=/obsolete','--entrypoint=node',image,'-e',script],check=True,stdout=subprocess.DEVNULL)
 path.rmdir()

def safe_remove_tree(path,root,mtime):
 import shutil,stat
 if root.is_symlink() or path.is_symlink() or path.parent.resolve()!=root.resolve() or not path.is_dir() or path.stat().st_mtime!=mtime:raise RuntimeError('Cleanup target changed or escaped its root')
 # Old Mac/build archives can contain directories without owner-write permission.
 # Touch only real directories in this already-authorized obsolete tree; never links.
 def writable(directory):
  st=directory.lstat()
  if not stat.S_ISDIR(st.st_mode) or directory.is_symlink():raise RuntimeError('Not a real cleanup directory')
  if st.st_uid==os.geteuid():directory.chmod(stat.S_IMODE(st.st_mode)|stat.S_IRUSR|stat.S_IWUSR|stat.S_IXUSR)
  elif not os.access(directory,os.R_OK|os.W_OK|os.X_OK):raise PermissionError('Cleanup directory is owned by another account: '+str(directory))
 try:
  writable(path)
  for current,dirs,_ in os.walk(path,followlinks=False):
   for name in dirs:
    directory=Path(current)/name
    if not directory.is_symlink():writable(directory)
  shutil.rmtree(path)
 except PermissionError:privileged_remove_tree(path,root)

def apply_cleanup(plan,base=BASE):
 import time
 assert base==BASE,'Production scope is fixed'
 health()
 current=(base/'gopark-current-sha').read_text().strip()
 if current!=plan['currentSha'] or str((base/'gopark-current').resolve())!=plan['current']:raise RuntimeError('Active release changed')
 for name in plan['keepBackups']:verify_backup(base/'backups'/name)
 # Check references again immediately before removing anything.
 fresh=inventory()
 fresh_plan=plan_cleanup(fresh)
 for key in ['keepBackups','protectedImageIds','protectedSourceDirectories']:
  if fresh_plan[key]!=plan[key]:raise RuntimeError('Protected resources changed; generate a new plan')
 before_containers={c['name']:(c['image'],c['running']) for c in fresh['containers']}
 allowed_refs={(im['id'],ref) for im in fresh_plan['removeImages'] for ref in im['refs']}
 removed_refs=0;skipped_refs=0
 for image in plan['removeImages']:
  for ref in image['refs']:
   if (image['id'],ref) not in allowed_refs:raise RuntimeError('Image is no longer eligible')
   try:
    actual=command('docker','image','inspect','--format','{{.Id}}',ref)
    if actual!=image['id']:raise RuntimeError('Image tag changed')
    subprocess.run(['docker','image','rm','--no-prune',ref],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    removed_refs+=1
   except subprocess.CalledProcessError:skipped_refs+=1 # Docker refuses images with new container references; never force.
 for rel in plan['removeReleases']:
  if rel['sha'] not in {r['sha'] for r in fresh_plan['removeReleases']}:raise RuntimeError('Source is no longer eligible')
  safe_remove_tree(base/'gopark-releases'/rel['sha'],base/'gopark-releases',rel['mtime'])
 for b in plan['removeBackups']:
  if b['name'] in plan['keepBackups'] or b['name'] not in {r['name'] for r in fresh_plan['removeBackups']}:raise RuntimeError('Backup is protected')
  safe_remove_tree(base/'backups'/b['name'],base/'backups',b['mtime'])
 for entry in plan.get('removeLooseBackups',[]):
  path=base/'backups'/entry['name']
  if entry['name'] not in {b['name'] for b in fresh_plan['removeLooseBackups']} or path.is_symlink() or path.parent.resolve()!=(base/'backups').resolve() or path.stat().st_mtime!=entry['mtime']:raise RuntimeError('Standalone backup changed')
  path.unlink()
 for raw in plan['removeArchives']:
  p=Path(raw)
  if raw not in fresh_plan['removeArchives'] or p.is_symlink() or p.resolve().parent!=Path('/tmp'):raise RuntimeError('Archive is no longer eligible')
  p.unlink()
 subprocess.run(['docker','image','prune','--force','--filter','until=24h'],check=True,stdout=subprocess.DEVNULL)
 subprocess.run(['docker','builder','prune','--all','--force','--filter','until=1h','--keep-storage','256MB'],check=True,stdout=subprocess.DEVNULL)
 health()
 after=inventory()
 after_containers={c['name']:(c['image'],c['running']) for c in after['containers']}
 if before_containers!=after_containers:raise RuntimeError('Container state changed')
 if {b['name'] for b in after['backups']}!=set(plan['keepBackups']):raise RuntimeError('Backup retention check failed')
 if (base/'gopark-current-sha').read_text().strip()!=current:raise RuntimeError('Release changed during cleanup')
 result={'health':'ok','containersUnchanged':True,'remainingBackups':plan['keepBackups'],'removedBackups':len(plan['removeBackups']),'removedSourceDirectories':len(plan['removeReleases']),'removedImageReferences':removed_refs,'skippedImageReferences':skipped_refs,'removedArchives':len(plan['removeArchives']),'removedStandaloneBackups':len(plan.get('removeLooseBackups',[])),'remainingLooseBackupFiles':[p.name for p in (base/'backups').iterdir() if p.is_file() or p.is_symlink()],'diskBefore':plan['diskBefore'],'diskAfter':after['disk'],'freedBytes':after['disk']['free']-plan['diskBefore']['free']}
 save_manifest(result,base/'.gopark-storage-cleanup-result.json')
 return result

if __name__=='__main__':
 from collections import Counter
 import sys,fcntl
 if len(sys.argv)>1:
  with open('/tmp/gopark-production-deploy.lock','a') as lock:
   fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
   if sys.argv[1]=='cleanup':
    health();plan=plan_cleanup(inventory());save_manifest(plan,BASE/'.gopark-storage-cleanup-plan.json');print('CLEANUP_PLAN '+json.dumps(plan_summary(plan)),flush=True)
    result=apply_cleanup(plan)
    print('CLEANUP_RESULT '+json.dumps({k:str(v) for k,v in result.items() if k not in ['diskBefore','diskAfter']}))
    print('DISK_GIB '+json.dumps({k:str(round(v/1024**3,2)) for k,v in result['diskAfter'].items()}))
   elif sys.argv[1]=='plan':
    health();plan=plan_cleanup(inventory());save_manifest(plan,BASE/'.gopark-storage-cleanup-plan.json');print('CLEANUP_PLAN '+json.dumps(plan_summary(plan)))
   elif sys.argv[1]=='apply':
    with open(BASE/'.gopark-storage-cleanup-plan.json') as file:plan=json.load(file)
    result=apply_cleanup(plan)
    print('CLEANUP_RESULT '+json.dumps({k:str(v) for k,v in result.items() if k not in ['diskBefore','diskAfter']}))
    print('DISK_GIB '+json.dumps({k:str(round(v/1024**3,2)) for k,v in result['diskAfter'].items()}))
   else:raise RuntimeError('Unknown maintenance mode')
  sys.exit(0)
 data=inventory()
 save_manifest(data,BASE/'.gopark-storage-inventory.json')
 summary={'diskGiB':{k:str(round(v/1024**3,2)) for k,v in data['disk'].items()},'backupCount':str(len(data['backups'])),'latestBackups':[{k:str(b[k]) for k in ['name','mtime','full']} for b in data['backups'][:5]],'releaseCount':str(len(data['releases'])),'containers':data['containers'],'bindMounts':data['bindMounts'],'imageCount':str(len(data['images'])),'imageRepositories':{k:str(v) for k,v in Counter(t.rsplit(':',1)[0] for im in data['images'] for t in im['tags']).items()}}
 print('STORAGE_SUMMARY '+json.dumps(summary))
