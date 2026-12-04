import net from 'node:net';
import { spawn } from 'node:child_process';
function check(path) {
  return new Promise((resolve,reject)=>{
    const s=net.createConnection(path);
    s.setTimeout(2000,()=>s.destroy(Error('timeout')));
    s.once('error',reject);
    s.once('connect',()=>{s.destroy();resolve()});
  });
}
try {
  await check(process.argv[2]==='worker'?'/data/control.sock':'/run/nod-exec/control.sock');
  if(process.argv[2]==='browser'){
    const child=spawn('/usr/local/bin/node',['/opt/nod-runtime/health.mjs','worker'],{uid:1000,gid:1000,stdio:'ignore'});
    const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve)});
    if(code!==0)throw Error('Browser not ready');
  }
}catch{process.exitCode=1}
