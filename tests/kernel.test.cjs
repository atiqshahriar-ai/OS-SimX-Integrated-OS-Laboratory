"use strict";
const assert=require("node:assert/strict");
const {Kernel,scenarioInfo,PAGE}=require("../kernel.js");
let passed=0;
function test(name,fn){fn();passed++;console.log("PASS",name);}
function execute(k,limit=2500){for(let i=0;i<limit;i++){k.assertInvariants();if(!k.step())break;}k.assertInvariants();return k.metrics();}
test("mixed workload: integrated CPU, page fault, I/O, protection and exit",()=>{
 const k=new Kernel();let sawConcurrent=false,sawResident=false,sawBlockedReady=false;
 for(let i=0;i<2500;i++){k.assertInvariants();if(!k.step())break;const t=k.timeline.at(-1);sawConcurrent||=t.pid!==null&&t.disk!==null;sawResident||=k.frames.some(f=>f.pid!==null);sawBlockedReady||=k.events.some(e=>e.type==="STATE"&&e.message.startsWith("Blocked → Ready"));}
 assert.equal(k.status(),"Complete");assert.equal(k.stats.completed,4);assert(k.stats.pageFaults>0);assert(k.stats.interrupts>0);assert(k.stats.contextSwitches>0);assert(sawConcurrent&&sawResident&&sawBlockedReady);assert.equal(k.stats.denied,1);assert(k.frames.every(f=>f.pid===null));assert(k.processes.every(p=>Object.keys(p.fds).length===0));assert.equal(k.files[1].data,"CSE323: saved by Owner");
});
test("memory translation, page table reverse map and actual eviction",()=>{
 const k=new Kernel({scenario:"paging",frames:3});let translated=false;
 for(let i=0;i<2500;i++){if(!k.step())break;k.assertInvariants();const t=k.lastTranslation;if(t&&t.pfn!==null){assert.equal(t.physical,t.pfn*PAGE+t.offset);translated=true;}}
 assert(translated);assert(k.stats.evictions>0);assert(k.stats.pageFaults>0);assert.equal(k.status(),"Complete");
});
test("FIFO vs LRU selects distinct frames on controlled accesses",()=>{
 for(const [replacement,expected] of [["FIFO",0],["LRU",1]]){
  const k=new Kernel({frames:2,replacement}),p=k.p(1);k.installPage(p,0);k.installPage(p,1);k.access(p,0);k.installPage(p,2);assert(!Object.hasOwn(p.pages,expected));assert(Object.hasOwn(p.pages,2));k.assertInvariants();
 }
});
test("file descriptors, read completion, owner-only write and denial",()=>{
 const k=new Kernel({scenario:"io"});execute(k);assert.equal(k.stats.denied,1);assert(k.p(1).lastRead.includes("abstractions"));assert.equal(k.p(2).lastRead,"CSE323: write completed");assert.equal(k.p(3).result,"");assert(k.events.some(e=>e.pid===3&&e.type==="PROTECT"&&e.message.startsWith("EACCES")));assert.equal(k.disk.completed,3);assert.equal(k.status(),"Complete");
});
test("unprotected shared counter loses update with RR quantum 1",()=>{
 const k=new Kernel({scenario:"race",quantum:1});execute(k);assert.equal(k.counter,1);assert.equal(k.stats.completed,2);
});
test("mutex protects counter and transfers ownership",()=>{
 const k=new Kernel({scenario:"mutex",quantum:1});execute(k);assert.equal(k.counter,2);assert(k.events.some(e=>e.type==="LOCK"&&e.message.includes("transferred")));assert.equal(k.locks.counter.owner,null);
});
test("opposing acquisition creates cycle and abort releases resources",()=>{
 const k=new Kernel({scenario:"deadlock",quantum:1});execute(k);assert.equal(k.status(),"Deadlocked");assert.deepEqual(k.cycle(),[1,2,1]);assert.equal(k.recover(1),true);assert.equal(k.cycle(),null);execute(k);assert.equal(k.status(),"Complete");assert.equal(k.stats.aborted,1);assert.equal(k.stats.completed,1);assert(Object.values(k.locks).every(l=>l.owner===null&&l.wait.length===0));
});
test("disk FCFS versus SSTF selection",()=>{
 for(const [diskPolicy,first] of [["FCFS",90],["SSTF",45]]){const k=new Kernel({diskPolicy});k.disk.queue=[{pid:1,track:90,kind:"test"},{pid:2,track:45,kind:"test"}];k.startDisk();assert.equal(k.disk.active.track,first);}
});
test("deterministic replay",()=>{const a=new Kernel(),b=new Kernel();assert.deepEqual(execute(a),execute(b));assert.deepEqual(a.timeline,b.timeline);assert.deepEqual(a.events,b.events);});
test("fork, inherited descriptor, wait and child exit notification",()=>{
 const k=new Kernel({scenario:"lifecycle"});execute(k);assert.equal(k.status(),"Complete");assert.equal(k.processes.length,2);assert.equal(k.p(2).ppid,1);assert.deepEqual(k.p(1).reaped,[2]);assert.equal(k.p(1).sysret,2);assert(k.p(2).lastRead.includes("abstractions"));assert(k.events.some(e=>e.type==="PROC"&&e.message.includes("wait blocks")));assert(k.events.some(e=>e.type==="PROC"&&e.message.includes("wait returns")));
});
test("accounting and invariants across 252 configurations",()=>{
 let bounded=0,total=0;
 for(const scenario of Object.keys(scenarioInfo))for(const policy of ["RR","FCFS","SJF"])for(const frames of [2,4,8])for(const replacement of ["FIFO","LRU"])for(const diskPolicy of ["FCFS","SSTF"]){
  const k=new Kernel({scenario,policy,quantum:1,frames,replacement,diskPolicy});const m=execute(k);total++;assert(m.cpu>=0&&m.cpu<=100&&m.io>=0&&m.io<=100);assert(m.completed+m.aborted<=k.processes.length);if(m.status==="Running")bounded++;
  if(scenario==="mutex")assert.equal(k.counter,2);if(m.status==="Deadlocked")assert(k.cycle());
 }
 assert.equal(total,252);console.log("  config sweep:",total,"; capped runs:",bounded);
});
console.log(passed+" test groups passed");
