import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createServer as httpsServer} from 'node:https';
import {X509Certificate} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {server,stop,request,login,passphrase} from './helpers.mjs';

test('guided connections require admin/CSRF, bind jobs, and check receiver identity and signed bucket access', {timeout:120000}, async()=>{
  const data=await mkdtemp(join(tmpdir(),'companion-connections-'));
  const control=join(data,'control'); await mkdir(control);
  const port=18436; let child;
  let credentialRequests=0;
  const impostor=createServer((req,res)=>{
    if(req.headers.authorization)credentialRequests++;
    res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,service:'s3',proof:'wrong'}));
  });
  await new Promise(resolve=>impostor.listen(0,'127.0.0.1',resolve));
  const fakeOrigin=`http://127.0.0.1:${impostor.address().port}`;
  const info=(providers=['cloudflare','tailscale'])=>writeFile(join(control,'agent.json'),JSON.stringify({updated_at:Math.floor(Date.now()/1000),providers,s3_origin:`http://127.0.0.1:${port}`,omni_origin:fakeOrigin}));
  try {
    const running=await server(port,data,{CONNECTION_CONTROL_DIR:control,S3_PUBLIC_URL:`http://127.0.0.1:${port}`});child=running.child;
    assert.equal((await request(port,'/api/setup',{setup:true,body:{name:'Connections Test',email:'connections@example.test',password:'initial connections password',backup_passphrase_confirmation:passphrase}})).status,200);
    const cookie=await login(port,'connections@example.test','initial connections password');
    const inspect=(address)=>request(port,'/api/omni/certificate',{cookie,body:{address}});
    assert.equal((await inspect(fakeOrigin)).status,400);
    assert.equal((await request(port,'/api/omni/certificate',{body:{address:'localhost'}})).status,401);
    const keyPath=join(data,'tls.key'), certPath=join(data,'tls.crt');
    execFileSync('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-addext','basicConstraints=critical,CA:FALSE','-keyout',keyPath,'-out',certPath],{stdio:'pipe'});
    const cert=await readFile(certPath);
    let hits=0;
    const tls=httpsServer({key:await readFile(keyPath),cert},(_,res)=>{hits++;res.end('Omni');});
    await new Promise(resolve=>tls.listen(0,'127.0.0.1',resolve));
    try {
      const address='https://127.0.0.1:'+tls.address().port;
      const locate=(address,certificate)=>request(port,'/api/omni/location',{cookie,body:{address,certificate}});
      const preview=await (await inspect(address+'/login?discard=1')).json();
      assert.equal(preview.origin,address);
      assert.equal(preview.is_ca,false);
      assert.equal(preview.fingerprint,new X509Certificate(cert).fingerprint256.replaceAll(':',''));
      assert.equal(preview.certificate.trim(),cert.toString().replaceAll('\r','').trim());
      assert.equal(hits,0);
      assert.equal((await locate(address,'')).status,400);
      assert.equal((await locate(address.replace('127.0.0.1','localhost'),preview.certificate)).status,400);
      assert.equal((await locate(address,preview.certificate)).status,200);
      assert.equal(hits,1);
    } finally {await new Promise(resolve=>tls.close(resolve));}
    // Unraid presents a private CA after the leaf. Only the CA verifies that leaf.
    const rootKey=join(data,'root.key'), rootCert=join(data,'root.crt'), csr=join(data,'tls.csr'), extensions=join(data,'tls.ext');
    const openssl=(...args)=>execFileSync('openssl',args,{stdio:'pipe'});
    openssl('req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1','-nodes','-days','1','-subj','/CN=Test Root','-addext','basicConstraints=critical,CA:TRUE','-keyout',rootKey,'-out',rootCert);
    openssl('req','-new','-key',keyPath,'-subj','/CN=Omni','-out',csr);
    await writeFile(extensions,'subjectAltName=IP:127.0.0.1\nbasicConstraints=critical,CA:FALSE\n');
    openssl('x509','-req','-in',csr,'-CA',rootCert,'-CAkey',rootKey,'-CAcreateserial','-days','1','-extfile',extensions,'-out',certPath);
    const root=await readFile(rootCert), leaf=await readFile(certPath);
    const chained=httpsServer({key:await readFile(keyPath),cert:Buffer.concat([leaf,root])},(_,res)=>res.end('Omni'));
    await new Promise(resolve=>chained.listen(0,'127.0.0.1',resolve));
    try {
      const address='https://127.0.0.1:'+chained.address().port;
      const preview=await(await inspect(address)).json();
      assert.equal(preview.is_ca,true);
      assert.equal(preview.fingerprint,new X509Certificate(root).fingerprint256.replaceAll(':',''));
      assert.equal((await request(port,'/api/omni/location',{cookie,body:{address,certificate:preview.certificate}})).status,200);
      chained.setSecureContext({key:await readFile(keyPath),cert:leaf});
      assert.equal((await inspect(address)).status,400,'no root supplied, never offer a CA-signed leaf');
    } finally {await new Promise(resolve=>chained.close(resolve));}
    const connect=(body)=>request(port,'/api/omni/connection',{cookie,body});
    assert.equal((await request(port,'/api/omni/connection')).status,401);
    assert.equal((await connect({profile:'tailscale'})).status,400);
    await info();
    await info(['cloudflare']);
    assert.equal((await connect({profile:'tailscale'})).status,400,'excluded connectors are rejected even when the agent is healthy');
    assert.deepEqual((await(await request(port,'/api/omni/connection',{cookie})).json()).providers,['cloudflare']);
    await info();
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/omni/connection`,{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({profile:'tailscale'})})).status,400);
    assert.equal((await connect({profile:'cloudflare',domain:'https://example.test/path'})).status,400);
    const located=await request(port,'/api/omni/location',{cookie,body:{address:fakeOrigin+'/login?next=home'}});assert.equal(located.status,200);assert.equal((await located.json()).origin,fakeOrigin);
    assert.equal((await request(port,'/api/omni/location',{cookie,body:{address:fakeOrigin,certificate:'-----BEGIN PRIVATE KEY-----'}})).status,400);
    assert.equal((await request(port,'/api/omni/location',{body:{address:fakeOrigin}})).status,401);
    const started=await connect({profile:'cloudflare'});assert.equal(started.status,200);
    const {id}=await started.json();const job=JSON.parse(await readFile(join(control,'request.json'),'utf8'));assert.equal(job.id,id);assert.equal(job.domain,'','domain is discovered after authorization, without another Docker option');
    assert.equal((await connect({profile:'tailscale'})).status,400,'parallel provider jobs are rejected');
    let result=await (await request(port,'/api/omni/connection',{cookie})).json();assert.equal(result.connection.state,'starting');
    await writeFile(join(control,'status.json'),JSON.stringify({id:'stale-job',state:'connected',profile:'tailscale',message:'stale',expires_at:job.expires_at}));
    result=await (await request(port,'/api/omni/connection',{cookie})).json();assert.equal(result.connection.state,'starting');
    await writeFile(join(control,'status.json'),JSON.stringify({id,state:'authorizing',profile:'cloudflare',auth_url:'https://dash.cloudflare.com/argotunnel?test-only',message:'Approve provider',expires_at:job.expires_at}));
    result=await (await request(port,'/api/omni/connection',{cookie})).json();assert.equal(result.connection.state,'authorizing');
    const integration={profile:'lan',companion_url:`http://127.0.0.1:${port}`,omni_url:fakeOrigin,s3_endpoint:`http://127.0.0.1:${port}`};
    const defaults=await(await request(port,'/api/omni',{cookie})).json();assert.equal(defaults.defaults.companion_url,integration.companion_url);assert.equal(defaults.defaults.s3_endpoint,integration.s3_endpoint);
    for(let n=0;n<40;n++){try{if((await fetch(`${integration.s3_endpoint}/.well-known/talos-companion?challenge=${'a'.repeat(64)}`)).ok)break;}catch{} await new Promise(resolve=>setTimeout(resolve,50));}
    assert.equal((await request(port,'/api/omni/check',{body:integration})).status,401);
    const check=await request(port,'/api/omni/check',{cookie,body:{...integration,s3_endpoint:fakeOrigin}});assert.equal(check.status,200,await check.clone().text());
    const checks=await check.json();assert.deepEqual(checks.checks.map(x=>[x.service,x.ok]),[['Companion',true],['Omni',true],['S3',true]]);assert.equal(checks.omni_to_s3_verified,false);
    const alias={...integration,companion_url:'http://localhost:'+port};
    assert.equal(checks.checks.find(x=>x.service==='S3').endpoint,integration.companion_url);
    assert.equal((await request(port,'/api/omni/connection/finish',{cookie,body:{...alias,companion_url:alias.companion_url+'/'}})).status,200);
    assert.equal((await request(port,'/api/login',{origin:alias.companion_url,body:{email:'connections@example.test',password:'initial connections password'}})).status,200,'verified public UI origin works without changing Docker PUBLIC_URL');
    assert.equal((await request(port,'/api/omni',{cookie})).status,200);
    assert.equal((await(await request(port,'/api/omni',{cookie})).json()).active_issuer,integration.companion_url,'network setup preserves the OIDC issuer');
    assert.equal((await request(port,'/api/login',{origin:'https://untrusted.example.test',body:{email:'connections@example.test',password:'initial connections password'}})).status,400);
    const savedPath=join(data,'connections','settings.json');const saved=JSON.parse(await readFile(savedPath,'utf8'));
    saved.integration.companion_url='https://verified-test-only.example.test';await writeFile(savedPath,JSON.stringify(saved));
    const legacyAccess = await (await request(port,'/api/companion/access',{cookie})).json();
    assert.equal(legacyAccess.accesses.length,1,'existing network settings are offered in the access catalogue');
    assert.equal(legacyAccess.accesses[0].verified_at,0,'legacy addresses need verification before Omni selection');
    const secureLogin=await request(port,'/api/login',{origin:saved.integration.companion_url,body:{email:'connections@example.test',password:'initial connections password'}});assert.equal(secureLogin.status,200);assert.match(secureLogin.headers.get('set-cookie'),/; Secure/);
    const wrong=await(await request(port,'/api/omni/check',{cookie,body:{...integration,companion_url:fakeOrigin,s3_endpoint:fakeOrigin}})).json();
    assert.equal(wrong.checks.find(x=>x.service==='Companion').ok,false);assert.equal(wrong.checks.find(x=>x.service==='S3').ok,false);assert.equal(credentialRequests,0,'no signed S3 requests are sent to an unverified destination');
    const discovered=await request(port,'/api/omni/discover',{cookie,body:{primary_config:'services:\n  api:\n    advertisedURL: https://omni.example.test\n'}});assert.equal((await discovered.json()).omni_url,'https://omni.example.test');
    await writeFile(join(control,'request.json'),JSON.stringify({...job,expires_at:0}));
    result=await(await request(port,'/api/omni/connection',{cookie})).json();assert.equal(result.connection.state,'expired');assert.equal(result.connection.auth_url,null);
    await info();assert.equal((await connect({profile:'tailscale'})).status,200,'expired jobs can be retried');
    assert.equal((await request(port,'/api/omni/connection',{cookie,method:'DELETE'})).status,200);
    assert.equal((await(await request(port,'/api/omni/connection',{cookie})).json()).connection.state,'expired');
    assert.equal((await connect({profile:'tailscale'})).status,200,'canceled authorization can be restarted');
    await request(port,'/api/omni/connection',{cookie,method:'DELETE'});
    await info();
    assert.equal((await connect({profile:'cloudflare',companion_url:'https://new.example.test'})).status,400,'renaming requires an existing provider connection');
    const providerDirectory=join(data,'connections','private');
    await mkdir(providerDirectory,{recursive:true});
    await writeFile(join(providerDirectory,'tailscale-active.json'),JSON.stringify({profile:'tailscale',companion_url:'https://old.tail.ts.net',omni_url:'https://old.tail.ts.net:8443',s3_endpoint:'https://old.tail.ts.net:10000'}));
    const renameSettings=JSON.parse(await readFile(savedPath,'utf8'));
    renameSettings.accesses=[{integration:{profile:'tailscale',companion_url:'https://old.tail.ts.net',omni_url:'',s3_endpoint:''},verified_at:100}];
    await writeFile(savedPath,JSON.stringify(renameSettings));
    const disconnectedRename=await request(port,'/api/omni/connection',{cookie,origin:'https://old.tail.ts.net',body:{profile:'tailscale',companion_url:'https://new.tail.ts.net'}});
    assert.equal(disconnectedRename.status,400);
    assert.match((await disconnectedRename.json()).error,/stays connected/,'renaming from the old hostname must not strand the setup page');
    for (const companion_url of ['https://new.other.ts.net','https://new.tail.ts.net:8443','https://new.tail.ts.net/path','http://new.tail.ts.net']) {
      assert.equal((await connect({profile:'tailscale',companion_url})).status,400,'unsupported hostname changes are rejected before provider mutation');
    }
    assert.equal((await connect({profile:'tailscale',companion_url:'https://new.tail.ts.net'})).status,200);
    const rename=JSON.parse(await readFile(join(control,'request.json'),'utf8'));
    assert.equal(rename.companion_url,'https://new.tail.ts.net','provider hostname edits are handed to the connection agent');
    assert.ok(!running.logs().includes('test-only'));
  } finally {if(child)await stop(child);await new Promise(resolve=>impostor.close(resolve));await rm(data,{recursive:true,force:true});}
});
