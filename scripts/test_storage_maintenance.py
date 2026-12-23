import datetime,gzip,io,json,os,tarfile,tempfile,time,unittest
from pathlib import Path
import storage_maintenance as m

class StorageMaintenanceTest(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.base=Path(self.temp.name)
  self.backups=self.base/'backups';self.releases=self.base/'gopark-releases';self.backups.mkdir();self.releases.mkdir();(self.base/'gopark').mkdir()
  self.now=time.time();self.shas=[c*40 for c in 'abcdef'];self.old=self.now-7200
  for sha in self.shas:(self.releases/sha).mkdir()
  self.data={'current':str(self.releases/self.shas[0]),'currentSha':self.shas[0],'disk':{'free':1000},'containers':[{'image':'current','name':'api','running':True},{'image':'stopped','name':'kept-stopped','running':False}],'bindMounts':[str(self.releases/self.shas[5]/'uploads')],'backups':[],'releases':[{'sha':s,'mtime':self.old,'bytes':0} for s in self.shas],'images':[]}
  self.image('current','gopark-api:'+self.shas[0]);self.image('old','gopark-api:'+self.shas[3]);self.image('stopped','gopark-api:stopped');self.image('other','unrelated:old');self.image('recent','gopark-api:recent',self.now)
  for i,sha in enumerate(self.shas[:3]):
   name='gopark-'+sha+'-backup';p=self.backups/name;p.mkdir()
   with gzip.open(p/'database.sql.gz','wb') as f:f.write(b'-- PostgreSQL database dump\n-- test fixture only\n')
   with tarfile.open(p/'configuration.tgz','w:gz') as f:
    for file in ['.env','secrets/test-only']:
     ti=tarfile.TarInfo(file);ti.size=1;f.addfile(ti,io.BytesIO(b'x'))
    ti=tarfile.TarInfo('secrets');ti.type=tarfile.DIRTYPE;f.addfile(ti)
   (p/'previous-directory').write_text(str(self.releases/self.shas[min(i+1,2)]))
   ref='gopark-rollback-api:'+sha;self.image('rollback-'+sha,ref)
   for file in ['api-image','worker-image','crm-web-image']:(p/file).write_text(ref)
   self.data['backups'].append({'name':name,'mtime':self.now-i,'full':True})
  (self.releases/self.shas[4]/'secrets').mkdir()
  self.partial=self.backups/'queue-old';self.partial.mkdir();self.data['backups'].append({'name':self.partial.name,'mtime':self.now+1,'full':False})
 def image(self,id,tag,stamp=None):
  self.data['images'].append({'id':id,'tags':[tag],'created':datetime.datetime.fromtimestamp(stamp or self.old,datetime.timezone.utc).isoformat(),'bytes':0})
 def test_retains_two_complete_backups_and_all_runtime_rollback_and_private_sources(self):
  p=m.plan_cleanup(self.data,self.base,now=self.now)
  self.assertEqual(p['keepBackups'],[b['name'] for b in self.data['backups'][:2]])
  self.assertEqual({b['name'] for b in p['removeBackups']},{self.data['backups'][2]['name'],'queue-old'})
  self.assertEqual([r['sha'] for r in p['removeReleases']],[self.shas[3]])
  removed={i['id'] for i in p['removeImages']};self.assertEqual(removed,{'old','rollback-'+self.shas[2]})
  self.assertIn(self.shas[4],p['sourcesWithPrivateFilesKept'])
 def test_missing_second_full_backup_refuses_cleanup(self):
  self.data['backups']=self.data['backups'][:1]
  with self.assertRaisesRegex(RuntimeError,'two complete'):m.plan_cleanup(self.data,self.base)
 def test_corrupt_newest_backup_refuses_cleanup(self):
  (self.backups/self.data['backups'][0]['name']/'database.sql.gz').write_bytes(b'broken')
  with self.assertRaises(Exception):m.plan_cleanup(self.data,self.base)
  self.assertTrue((self.backups/self.data['backups'][2]['name']).is_dir())
 def test_missing_rollback_image_refuses_cleanup(self):
  self.data['images']=[im for im in self.data['images'] if im['id']!='rollback-'+self.shas[0]]
  with self.assertRaisesRegex(RuntimeError,'Rollback images'):m.plan_cleanup(self.data,self.base)
 def test_safe_delete_rejects_symlink_escape_and_changed_directory(self):
  target=self.base/'keep';target.mkdir();(target/'sentinel').write_text('keep')
  link=self.backups/'unsafe';link.symlink_to(target,target_is_directory=True)
  with self.assertRaises(RuntimeError):m.safe_remove_tree(link,self.backups,link.stat().st_mtime)
  with self.assertRaises(RuntimeError):m.safe_remove_tree(target,self.backups,target.stat().st_mtime)
  normal=self.backups/'normal';normal.mkdir()
  with self.assertRaises(RuntimeError):m.safe_remove_tree(normal,self.backups,0)
  self.assertEqual((target/'sentinel').read_text(),'keep')
 def test_read_only_archived_directories_can_be_deleted_without_following_links(self):
  p=self.backups/'readonly';p.mkdir();child=p/'icons';child.mkdir();(child/'._icons').write_text('obsolete')
  keep=self.base/'outside';keep.mkdir();(keep/'sentinel').write_text('keep');(p/'link').symlink_to(keep,target_is_directory=True)
  child.chmod(0o500);p.chmod(0o500)
  m.safe_remove_tree(p,self.backups,p.stat().st_mtime)
  self.assertFalse(p.exists());self.assertEqual((keep/'sentinel').read_text(),'keep')
 def test_recent_directory_mtime_does_not_pin_an_obsolete_release(self):
  self.data['releases'][3]['mtime']=self.now
  self.assertIn(self.shas[3],[r['sha'] for r in m.plan_cleanup(self.data,self.base,now=self.now)['removeReleases']])
 def test_resume_pins_original_two_even_if_partial_delete_changes_directory_mtime(self):
  snapshot=self.base/'.gopark-storage-inventory.json';snapshot.write_text(json.dumps(self.data))
  self.data['backups'][2]['mtime']=self.now+1000
  self.assertEqual(m.plan_cleanup(self.data,self.base,now=self.now)['keepBackups'],[b['name'] for b in self.data['backups'][:2]])
 def test_backup_date_in_name_has_priority_over_directory_mtime(self):
  self.assertLess(m.backup_created_at({'name':'gopark-old-20261221T093703Z','mtime':self.now+9999999}),m.backup_created_at({'name':'gopark-new-20261223T050221Z','mtime':0}))
 def test_privileged_helper_refuses_any_path_outside_scoped_production_roots(self):
  with self.assertRaisesRegex(RuntimeError,'escaped'):m.privileged_remove_tree(self.backups,self.base)
 def test_old_standalone_backups_are_eligible_but_recent_files_and_symlinks_are_kept(self):
  old=self.backups/'old.sql.gz';old.write_text('fixture');os.utime(old,(self.old,self.old))
  recent=self.backups/'new.sql.gz';recent.write_text('keep')
  link=self.backups/'linked.tgz';link.symlink_to(old)
  self.assertEqual([b['name'] for b in m.plan_cleanup(self.data,self.base,now=self.now)['removeLooseBackups']],['old.sql.gz'])
 def test_docker_nanosecond_timestamp_supported(self):
  self.assertTrue(m.older_than_hour('2020-01-01T00:00:00.123456789Z',self.now))

if __name__=='__main__':unittest.main()
