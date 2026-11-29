// Minimal CLI compatibility for Nod's pinned workspace/browser provider.
export const MAX_HEADER = 65536;
export const MAX_FRAME = 1024 * 1024;
export const SOCKET_GID = 1003;
export const socketPath = (role) => '/run/nod-' + role + '-exec/control.sock';
export function validate(role, request) {
  if (!request || Object.getPrototypeOf(request) !== Object.prototype ||
      Object.keys(request).some(k => !['user','cwd','cmd'].includes(k)) ||
      !Array.isArray(request.cmd) || !request.cmd.length ||
      request.cmd.some(s => typeof s !== 'string' || s.includes('\0'))) throw Error('Invalid request');
  const { user, cwd, cmd } = request;
  if (role === 'browser') {
    if (user !== 'node' || cwd !== '' ||
        !['["node","/app/bridge.mjs"]','["node","/app/bridge.mjs","--multiplex"]'].includes(JSON.stringify(cmd)))
      throw Error('Browser command refused');
    return { uid:1000,gid:1000,cwd:'/app',cmd };
  }
  if (role !== 'workspace' || typeof cwd !== 'string') throw Error('Invalid target');
  const match = /^([2-5]\d{4}):1002$/.exec(user);
  if (user === 'node' && (cwd === '/var/tmp' || /^\/workspace\/[0-9a-f-]{36}$/.test(cwd)))
    return { uid:1000,gid:1000,cwd,cmd };
  if (match && cwd === '/var/tmp') return { uid:Number(match[1]),gid:1002,cwd,cmd };
  throw Error('Workspace command refused');
}
export function parseArgs(args) {
  if (args[0] !== 'exec') throw Error('Only non-TTY Nod exec is supported');
  let i=1, user, cwd='', interactive=false;
  const seen = new Set();
  while (i < args.length && args[i].startsWith('-')) {
    const flag=args[i++];
    if (seen.has(flag)) throw Error('Duplicate option');
    seen.add(flag);
    if (flag === '-i') interactive=true;
    else if (flag === '--user') user=args[i++];
    else if (flag === '--workdir') cwd=args[i++];
    else throw Error('Unsupported option');
  }
  const target=args[i++];
  const role=target === 'nod-workspace' ? 'workspace' : target === 'nod-browser' ? 'browser' : null;
  if (!role || !interactive) throw Error('Invalid target or interactive mode');
  const request={user,cwd,cmd:args.slice(i)};
  validate(role,request);
  return {role,request};
}
export function frame(type, payload) {
  if (!Buffer.isBuffer(payload)) payload=Buffer.from(payload);
  if (payload.length > MAX_FRAME) throw Error('Frame too large');
  const header=Buffer.alloc(5);
  header[0]=type; header.writeUInt32BE(payload.length,1);
  return Buffer.concat([header,payload]);
}
