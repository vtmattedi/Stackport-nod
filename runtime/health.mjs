import net from 'node:net';
const paths=['/run/nod-exec/control.sock'];
if(process.argv[2]==='browser')paths.push('/data/control.sock');
try{
  await Promise.all(paths.map(path=>new Promise((resolve,reject)=>{
    const s=net.createConnection(path);
    s.setTimeout(2000,()=>s.destroy(Error('timeout')));
    s.once('error',reject);
    s.once('connect',()=>{s.destroy();resolve()});
  })));
}catch{process.exitCode=1}
