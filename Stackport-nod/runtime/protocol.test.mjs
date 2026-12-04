import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs,validate,frame } from './protocol.mjs';
test('workspace standard identity',()=>{
  const {role,request}=parseArgs(['exec','-i','--user','node','--workdir','/workspace/12345678-1234-1234-1234-123456789abc','nod-workspace','/usr/bin/python3','-I']);
  assert.equal(role,'workspace');assert.equal(validate(role,request).uid,1000);
});
test('connected CLI identity',()=>{
  const {role,request}=parseArgs(['exec','-i','--user','23456:1002','--workdir','/var/tmp','nod-workspace','python3']);
  assert.equal(validate(role,request).uid,23456);assert.equal(validate(role,request).gid,1002);
});
test('browser allows exactly pinned bridges',()=>{
  for(const suffix of [[],['--multiplex']])assert.equal(parseArgs(['exec','-i','--user','node','nod-browser','node','/app/bridge.mjs',...suffix]).role,'browser');
  assert.throws(()=>parseArgs(['exec','-i','--user','node','nod-browser','sh']));
});
test('deny unsafe users, targets and flags',()=>{
  for(const args of [
    ['run','alpine'],['exec','-i','--user','root','nod-workspace','sh'],
    ['exec','-i','--privileged','--user','node','nod-browser','node','/app/bridge.mjs'],
    ['exec','-i','--user','node','--workdir','/etc','nod-workspace','sh'],
    ['exec','-i','--user','node','nod-other','sh'],
    ['exec','-i','--user','1000:1003','--workdir','/var/tmp','nod-workspace','sh']
  ])assert.throws(()=>parseArgs(args));
  assert.throws(()=>validate('workspace',{user:'node',cwd:'/var/tmp',cmd:['sh'],env:{}}));
});
test('binary stream frame',()=>{
  const result=frame(1,Buffer.from([0,255,42]));
  assert.equal(result[0],1);assert.equal(result.readUInt32BE(1),3);
  assert.deepEqual(result.subarray(5),Buffer.from([0,255,42]));
});
