import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';

// Keep normal installation small: user-facing features belong in the app's
// wizard, not in new environment variables, ports, mounts, or sidecar services.
// A genuine deployment change requires reviewing this explicit contract.
const reason='Keep Docker for deployment settings; put user setup in the in-app wizard instead of adding container parameters.';
const root=resolve(import.meta.dirname,'../../..');
const read=path=>readFileSync(resolve(root,path),'utf8');
const sorted=values=>[...values].sort();

test('the image and receiver use only the shared listener',()=>{
  assert.match(read('Dockerfile'),/^EXPOSE 8080$/m);
  assert.doesNotMatch(read('Dockerfile'),/S3_LISTEN_ADDR/);
  assert.doesNotMatch(read('server/storage/receiver/mod.rs'),/TcpListener|S3_LISTEN_ADDR/);
});

for(const [file,variables,environment] of [
  ['compose.yaml',['PUID','PGID','WEB_PORT','SETUP_TOKEN','BACKUP_PASSPHRASE','DATA_PATH','OMNI_READER_ENDPOINT','OMNI_READER_KEY'],['SETUP_TOKEN','BACKUP_PASSPHRASE','RUST_LOG','OMNI_READER_ENDPOINT','OMNI_READER_KEY']],
  ['deploy/compose.hub.yaml',['TALOS_COMPANION_IMAGE','PUID','PGID','WEB_PORT','SETUP_TOKEN','BACKUP_PASSPHRASE','DATA_PATH'],['SETUP_TOKEN','BACKUP_PASSPHRASE']],
]) test(`${file} keeps the existing Docker setup contract`,()=>{
  const source=read(file);
  if(file==='compose.yaml'){
    for(const key of ['OMNI_READER_ENDPOINT','OMNI_READER_KEY']){
      assert.ok(source.split(/\r?\n/).some(line=>line.trim()===key+': "${'+key+':-}"'),key+' must remain optional and empty by default');
    }
  }
  assert.deepEqual(sorted(new Set([...source.matchAll(/\$\{([A-Z0-9_]+)/g)].map(m=>m[1]))),sorted(variables),reason);
  assert.deepEqual([...source.matchAll(/^  ([a-z][a-z_-]*):/gm)].map(m=>m[1]),['companion'],reason);
  const block=/^    environment:\r?\n((?:^      .*\r?\n)+)/m.exec(source)?.[1]??'';
  const lines=block.trim().split(/\r?\n/);
  const keys=[...block.matchAll(/^      ([A-Z_]+):/gm)].map(m=>m[1]);
  assert.equal(lines.length,keys.length,reason);
  assert.deepEqual(sorted(keys),sorted(environment),reason);
  assert.deepEqual(sorted([...source.matchAll(/^      - "([^"]+)"/gm)].map(m=>m[1])),sorted(['${WEB_PORT:-8080}:8080','${DATA_PATH:-./data}:/data']),reason);
  assert.deepEqual([...source.matchAll(/^        target: (.+)$/gm)].map(m=>m[1].trim()),[],reason);
});

for(const file of ['deploy/unraid/talos-companion.xml','dist/community-apps/templates/talos-companion.xml'].filter(path=>existsSync(resolve(root,path)))) {
  test(`${file} adds no Unraid parameters or privileges`,()=>{
    const source=read(file);
    const parameters=[...source.matchAll(/<Config\b([^>]*)>/g)].map(([,attrs])=>{
      const attr=name=>new RegExp(`${name}="([^"]*)"`).exec(attrs)?.[1];
      return `${attr('Type')}:${attr('Target')}`;
    });
    assert.deepEqual(sorted(parameters),sorted(['Port:8080','Path:/data','Path:/omni-managed','Variable:SETUP_TOKEN','Variable:BACKUP_PASSPHRASE']),reason);
    assert.equal(/<ExtraParams>([^<]*)<\/ExtraParams>/.exec(source)?.[1],'--user 99:100 --read-only --cap-drop ALL --security-opt no-new-privileges:true',reason);
    assert.match(source,/<Privileged>false<\/Privileged>/,reason);
  });
}

test('release inputs and distribution files agree with Cargo',()=>{
  const version=/^version = "([^"]+)"$/m.exec(read('Cargo.toml'))?.[1];
  assert.ok(version);
  const lock=JSON.parse(read('package-lock.json'));
  assert.equal(JSON.parse(read('package.json')).version,version,'package.json');
  assert.equal(lock.version,version,'package-lock.json');
  assert.equal(lock.packages[''].version,version,'package-lock.json root');
  assert.equal(/name = "talos-companion"\s+version = "([^"]+)"/.exec(read('Cargo.lock'))?.[1],version,'Cargo.lock');
  assert.equal(/version:\s+description:.*\s+required: true\s+default: '([^']+)'/.exec(read('.github/workflows/release.yml'))?.[1],version,'workflow default');
  if(process.env.RELEASE_VERSION!==undefined) assert.equal(process.env.RELEASE_VERSION,version,'requested release');

  const image=`holblin/talos-companion:${version}`;
  assert.equal(/image: \$\{TALOS_COMPANION_IMAGE:-([^}]+)\}/.exec(read('deploy/compose.hub.yaml'))?.[1],image,'Compose');
  assert.equal(/^# TALOS_COMPANION_IMAGE=(.+)$/m.exec(read('.env.example'))?.[1],image,'.env.example');
  assert.equal(/^IMAGE=(.+)$/m.exec(read('delivery/operations/provision/home-setup.sh'))?.[1],image,'Unraid helper');
  for(const file of ['README.md','docs/unraid.md','docs/home-setup.md','docs/publishing.md']){
    const pins=read(file).match(/holblin\/talos-companion:\d[\w.-]*/g)??[];
    assert.ok(pins.length>0,`Missing release target in ${file}`);
    for(const pin of pins) assert.equal(pin,image,file);
  }
});

test('generated Unraid bundle pins the checked release', {
  skip: !process.env.CHECK_RELEASE_BUNDLE && !existsSync(resolve(root,'dist/community-apps/templates/talos-companion.xml')),
},()=>{
  const version=JSON.parse(read('package.json')).version;
  const image=`${process.env.RELEASE_NAMESPACE??'holblin'}/talos-companion:${version}`;
  const xml=read('dist/community-apps/templates/talos-companion.xml');
  assert.equal(/<Repository>([^<]+)<\/Repository>/.exec(xml)?.[1],image);
  assert.ok(read('dist/community-apps/README.md').includes('`'+image+'`'));
});
