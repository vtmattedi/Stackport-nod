import net from 'node:net';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { MAX_HEADER, SOCKET_GID, validate, frame } from './protocol.mjs';

const role=process.argv[2];
if (!['workspace','browser'].includes(role) || process.getuid() !== 0) throw Error('Invalid sandbox supervisor');
const dir='/run/nod-exec', path=dir+'/control.sock';
const info=fs.lstatSync(dir);
if (!info.isDirectory() || info.uid !== 0) throw Error('Unsafe socket directory');
fs.chownSync(dir,0,SOCKET_GID);
fs.chmodSync(dir,0o750);
try {
  const old=fs.lstatSync(path);
  if (!old.isSocket() || old.uid !== 0) throw Error('Unsafe socket file');
  fs.unlinkSync(path);
} catch(e) { if(e.code !== 'ENOENT') throw e; }

// Children inherit no application credentials, control group, or elevated privileges.
// The outer Compose container enforces no-new-privileges and a narrow cap set.
function childEnv(uid) {
  const env={};
  for (const key of ['PATH','LANG','NPM_CONFIG_PREFIX','PIPX_HOME','PIPX_BIN_DIR','NODE_VERSION','YARN_VERSION','HOSTNAME']) {
    if (process.env[key] !== undefined) env[key]=process.env[key];
  }
  env.HOME=uid===1000?'/home/node':'/var/tmp';
  return env;
}
let worker;
if(role==='browser') {
  worker=spawn('/usr/local/bin/node',['/app/worker.mjs'],{
    uid:1000,gid:1000,cwd:'/app',env:childEnv(1000),stdio:['ignore','inherit','inherit']
  });
  worker.on('error',()=>process.exit(1));
  worker.on('exit',()=>process.exit(1));
}
let active=0;
const server=net.createServer({allowHalfOpen:true},socket=>{
  if(active>=32){socket.destroy();return;}
  active++;
  let header=Buffer.alloc(0), child, finished=false, killTimer;
  const fail=()=>{if(!socket.destroyed) socket.end(frame(2,'Runtime request refused.\n'))};
  const terminate=()=>{
    if(!child || finished)return;
    child.stdin.end();
    // The upstream Python supervisor cancels its own process tree on EOF.
    // Fall back to killing the transport process group if it fails to stop.
    killTimer=setTimeout(()=>{
      if(!finished && child.pid)try{process.kill(-child.pid,'SIGKILL')}catch{}
    },8000);
    killTimer.unref();
  };
  socket.on('error',()=>socket.destroy());
  socket.on('close',()=>{active--;terminate();child?.stdout.resume();child?.stderr.resume()});
  socket.setTimeout(10000,()=>socket.destroy());
  function start(chunk){
    const newline=chunk.indexOf(10);
    if(newline<0){
      if(header.length+chunk.length>MAX_HEADER){socket.destroy();return;}
      header=Buffer.concat([header,chunk]);return;
    }
    if(header.length+newline>MAX_HEADER){socket.destroy();return;}
    socket.pause();socket.removeListener('data',start);socket.setTimeout(0);
    let spec;
    try{spec=validate(role,JSON.parse(Buffer.concat([header,chunk.subarray(0,newline)]).toString('utf8')))}
    catch{fail();return;}
    try{
      child=spawn(spec.cmd[0],spec.cmd.slice(1),{
        cwd:spec.cwd,uid:spec.uid,gid:spec.gid,env:childEnv(spec.uid),
        shell:false,detached:true,stdio:['pipe','pipe','pipe']
      });
    }catch{socket.end(frame(3,'127'));return;}
    child.stdin.on('error',()=>{});
    child.on('error',()=>{if(!socket.destroyed)socket.write(frame(2,'Runtime command could not start.\n'))});
    for(const [stream,type] of [[child.stdout,1],[child.stderr,2]]) {
      stream.on('data',data=>{
        if(socket.destroyed)return;
        if(!socket.write(frame(type,data))){
          stream.pause();
          socket.once('drain',()=>stream.resume());
        }
      });
    }
    child.on('close',(code)=>{
      finished=true;clearTimeout(killTimer);
      if(!socket.destroyed)socket.end(frame(3,String(code??127)));
    });
    const tail=chunk.subarray(newline+1);
    if(tail.length)child.stdin.write(tail);
    socket.pipe(child.stdin);
    socket.resume();
  }
  socket.on('data',start);
  socket.on('end',()=>{if(!child&&!socket.writableEnded)socket.end()});
});
server.on('error',error=>{console.error('Sandbox supervisor:',error.message);process.exit(1)});
server.listen(path,()=>{
  fs.chownSync(path,0,SOCKET_GID);fs.chmodSync(path,0o660);
});
for(const sig of ['SIGTERM','SIGINT']) process.on(sig,()=>{
  if(worker)worker.kill('SIGTERM');
  process.exit(0);
});
