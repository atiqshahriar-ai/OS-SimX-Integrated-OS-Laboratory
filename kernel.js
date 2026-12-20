/* OS-SimX 2.0 — deterministic, single-core educational OS model.
 * This file is dependency-free and shared by browser and Node tests. */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports) module.exports=api;
  else root.SimX=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const PAGE=256;
const cpu=(page=0,offset=16)=>({op:"cpu",address:page*PAGE+offset});
const call=(name,arg)=>({op:"sys",name,arg});
const end=()=>call("exit");
const mk=(name,arrival,program,role="user")=>({name,arrival,program,role});
const calc=(pages)=>pages.map((p,i)=>cpu(p,(i*19+8)%PAGE));
const scenarioInfo={
 mixed:{name:"Multiprogrammed system",description:"Four programs compete for a single CPU, physical frames and a disk. Watch a file read or page fault block one process while another runs.",goal:"Explain how multiprogramming overlaps CPU and I/O and why a process moves between Ready, Running and Blocked."},
 lifecycle:{name:"Parent and child processes",description:"A parent opens a file, creates a child with a modeled fork, waits for its exit, then resumes. Inspect PID, PPID, descriptors and return values.",goal:"Explain process creation, descriptor inheritance, fork return values, blocking wait and child termination."},
 paging:{name:"Virtual memory pressure",description:"Two address spaces repeatedly reference different virtual pages, forcing eviction when the frame pool fills.",goal:"Compare FIFO vs LRU, trace VPN → PFN and explain page faults versus ordinary memory references."},
 io:{name:"File I/O and protection",description:"A reader, file owner and unauthorized client invoke open, read, write and close through the kernel.",goal:"Trace the descriptor → inode → disk path and identify a denied access."},
 race:{name:"Race condition",description:"Two programs execute load, increment and store on the same counter without mutual exclusion.",goal:"Show a lost update at quantum 1: expected counter 2, actual counter 1."},
 mutex:{name:"Critical section",description:"The same counter workload, guarded by a binary mutex. A waiting process blocks instead of spinning.",goal:"Explain atomic lock acquisition, blocking, release and why the final counter is 2."},
 deadlock:{name:"Deadlock and recovery",description:"Two programs acquire A and B in opposite order. With Round Robin quantum 1, a circular wait appears.",goal:"Identify the wait-for cycle, the four Coffman conditions and recover by terminating one process."}
};
function workload(key){
 switch(key){
 case "lifecycle":return [mk("Parent",0,[call("open",{path:"/shared.txt",mode:"r"}),call("fork",{childProgram:[call("getpid"),call("read",3),...calc([0,1]),call("close",3),end()]}),call("wait"),call("close",3),end()])];
 case "paging":return [mk("Compiler",0,[...calc([0,1,2,0,3,1,0,2,4,0]),end()]),mk("Editor",1,[...calc([0,1,0,2,1,3,0,1]),end()])];
 case "io":return [mk("Reader",0,[call("open",{path:"/shared.txt",mode:"r"}),call("read",3),call("close",3),end()]),mk("Owner",0,[call("open",{path:"/notes.txt",mode:"rw"}),call("write",{fd:3,data:"CSE323: write completed"}),call("read",3),call("close",3),end()]),mk("Guest",1,[call("open",{path:"/notes.txt",mode:"r"}),end()])];
 case "race":
 case "mutex":return ["Worker A","Worker B"].map(name=>mk(name,0,[...(key==="mutex"?[call("lock","counter")]:[]),{op:"load"},{op:"increment"},{op:"store"},...(key==="mutex"?[call("unlock","counter")]:[]),end()]));
 case "deadlock":return [mk("Worker A",0,[call("lock","A"),call("lock","B"),call("unlock","B"),call("unlock","A"),end()]),mk("Worker B",0,[call("lock","B"),call("lock","A"),call("unlock","A"),call("unlock","B"),end()])];
 default:return [mk("Compiler",0,[...calc([0,1,0]),call("open",{path:"/shared.txt",mode:"r"}),call("read",3),...calc([2,1]),call("close",3),end()]),mk("Editor",1,[...calc([0,0,1,2,0,2]),end()]),mk("Owner",2,[call("open",{path:"/notes.txt",mode:"rw"}),call("write",{fd:3,data:"CSE323: saved by Owner"}),call("close",3),...calc([0,1]),end()]),mk("Guest",4,[call("open",{path:"/notes.txt",mode:"r"}),...calc([0,1]),end()])];
 }
}
const integer=(n,lo,hi,d)=>Number.isInteger(+n)&&+n>=lo&&+n<=hi?+n:d;
const clone=x=>JSON.parse(JSON.stringify(x));
class Kernel{
 constructor(options={}){
  this.scenario=Object.hasOwn(scenarioInfo,options.scenario)?options.scenario:"mixed";
  this.config={policy:["RR","FCFS","SJF"].includes(options.policy)?options.policy:"RR",quantum:integer(options.quantum,1,8,2),frames:integer(options.frames,2,12,4),replacement:options.replacement==="FIFO"?"FIFO":"LRU",diskPolicy:options.diskPolicy==="SSTF"?"SSTF":"FCFS"};
  this.time=0;this.state="booted";this.mode="Idle";this.current=null;this.lastDispatch=null;this.slice=0;this.ready=[];this.processes=[];this.frames=Array.from({length:this.config.frames},(_,id)=>({id,pid:null,vpn:null,loaded:0,used:0}));this.tlb=[];this.disk={head:40,active:null,queue:[],movement:0,completed:0,busy:0};this.files=[{path:"/shared.txt",inode:10,owner:"root",publicRead:true,track:24,data:"Operating systems provide abstractions."},{path:"/notes.txt",inode:11,owner:"Owner",publicRead:false,track:83,data:"Private study notes."}];
  this.locks={A:{owner:null,wait:[]},B:{owner:null,wait:[]},counter:{owner:null,wait:[]}};this.counter=0;this.events=[];this.timeline=[];this.sequence=0;this.stats={dispatches:0,contextSwitches:0,cpuBusy:0,userTicks:0,kernelTicks:0,pageFaults:0,refs:0,tlbHits:0,evictions:0,syscalls:0,interrupts:0,denied:0,completed:0,aborted:0};this.lastTranslation=null;
  workload(this.scenario).forEach(spec=>this.addProcess(spec));this.log("BOOT","Kernel initialized • "+this.config.frames+" frames, "+this.config.policy+" scheduler");
 }
 addProcess(spec){
  if(this.time!==0)throw Error("Add processes before the first tick.");
  const p={pid:this.processes.length+1,ppid:spec.ppid??null,children:[],reaped:[],waitingChild:null,sysret:null,name:String(spec.name),arrival:spec.arrival,program:clone(spec.program),role:spec.role||"user",state:"New",pc:0,acc:0,wait:0,start:null,finish:null,cpu:0,faults:0,reason:"Awaiting admission",fds:{},pages:{},lastRead:"",result:"",switches:0};
  this.processes.push(p);return p;
 }
 p(pid){return this.processes.find(p=>p.pid===pid);}
 log(type,message,pid=null){this.events.push({t:this.time,type,message,pid});if(this.events.length>600)this.events.shift();}
 transition(p,state,reason){if(p.state!==state)this.log("STATE",p.state+" → "+state+" · "+reason,p.pid);p.state=state;p.reason=reason;}
 enqueue(p,reason){this.transition(p,"Ready",reason);if(!this.ready.includes(p.pid))this.ready.push(p.pid);}
 admit(){for(const p of this.processes)if(p.state==="New"&&p.arrival<=this.time)this.enqueue(p,"admitted by long-term scheduler");}
 dispatch(){
  if(this.current!==null||!this.ready.length)return;
  if(this.config.policy==="SJF"){
   const burst=p=>{let n=0;for(let i=p.pc;i<p.program.length&&p.program[i].op!=="sys";i++)n++;return Math.max(1,n);};
   let best=0;for(let i=1;i<this.ready.length;i++)if(burst(this.p(this.ready[i]))<burst(this.p(this.ready[best])))best=i;
   this.current=this.ready.splice(best,1)[0];
  }else this.current=this.ready.shift();
  const p=this.p(this.current);this.stats.dispatches++;p.switches++;
  if(this.lastDispatch!==null&&this.lastDispatch!==p.pid){this.stats.contextSwitches++;this.tlb=[];this.log("CONTEXT","Save P"+this.lastDispatch+" PCB; restore P"+p.pid+" PCB; flush TLB",p.pid);}
  this.lastDispatch=p.pid;this.slice=0;if(p.start===null)p.start=this.time;
  this.transition(p,"Running","short-term scheduler dispatch");
 }
 block(p,reason){this.transition(p,"Blocked",reason);if(this.current===p.pid)this.current=null;}
 request(p,kind,track,detail={}){this.disk.queue.push({id:++this.sequence,pid:p.pid,kind,track,detail});this.log("I/O","Queued "+kind+" at track "+track,p.pid);this.block(p,kind);}
 startDisk(){
  if(this.disk.active||!this.disk.queue.length)return;
  let i=0;if(this.config.diskPolicy==="SSTF")for(let k=1;k<this.disk.queue.length;k++)if(Math.abs(this.disk.queue[k].track-this.disk.head)<Math.abs(this.disk.queue[i].track-this.disk.head))i=k;
  const r=this.disk.queue.splice(i,1)[0];const movement=Math.abs(r.track-this.disk.head);this.disk.movement+=movement;
  r.remaining=2+Math.ceil(movement/30);r.duration=r.remaining;this.disk.active=r;this.log("I/O","Controller servicing "+r.kind+" ("+r.duration+" ticks)",r.pid);
 }
 completeDisk(){
  const r=this.disk.active;if(!r||r.remaining>0)return;
  this.disk.active=null;this.disk.head=r.track;this.disk.completed++;this.stats.interrupts++;
  this.log("IRQ","Disk completion interrupt → kernel handler",r.pid);
  const p=this.p(r.pid);if(!p||p.state!=="Blocked")return;
  if(r.kind==="page fault")this.installPage(p,r.detail.vpn);
  if(r.kind==="read"){const file=this.files.find(f=>f.inode===r.detail.inode);p.lastRead=file.data;p.result="read "+file.data.length+" characters";this.log("FS","read returned: "+file.data,p.pid);}
  if(r.kind==="write"){const file=this.files.find(f=>f.inode===r.detail.inode);file.data=r.detail.data;p.result="write completed";this.log("FS","inode "+file.inode+" updated",p.pid);}
  this.enqueue(p,"I/O interrupt completed");
 }
 installPage(p,vpn){
  if(Object.hasOwn(p.pages,vpn))return;
  let f=this.frames.find(f=>f.pid===null);
  if(!f){const key=this.config.replacement==="FIFO"?"loaded":"used";f=this.frames.reduce((a,b)=>b[key]<a[key]?b:a);delete this.p(f.pid).pages[f.vpn];this.tlb=this.tlb.filter(e=>e.pfn!==f.id);this.stats.evictions++;this.log("MMU","Evict P"+f.pid+" page "+f.vpn+" from frame "+f.id);}
  f.pid=p.pid;f.vpn=vpn;f.loaded=++this.sequence;f.used=f.loaded;p.pages[vpn]=f.id;this.log("MMU","Page P"+p.pid+":"+vpn+" loaded in frame "+f.id,p.pid);
 }
 access(p,address){
  const vpn=Math.floor(address/PAGE),offset=address%PAGE;
  this.stats.refs++;
  if(!Object.hasOwn(p.pages,vpn)){p.faults++;this.stats.pageFaults++;this.lastTranslation={pid:p.pid,address,vpn,offset,pfn:null,physical:null,result:"Page fault"};this.log("FAULT","Not-present PTE for VPN "+vpn+"; trap into kernel",p.pid);this.request(p,"page fault",(p.pid*19+vpn*13)%100,{vpn});return false;}
  const pfn=p.pages[vpn],hit=this.tlb.some(e=>e.pid===p.pid&&e.vpn===vpn&&e.pfn===pfn);
  if(hit)this.stats.tlbHits++;else{this.tlb.push({pid:p.pid,vpn,pfn});if(this.tlb.length>4)this.tlb.shift();}
  this.frames[pfn].used=++this.sequence;this.lastTranslation={pid:p.pid,address,vpn,offset,pfn,physical:pfn*PAGE+offset,result:hit?"TLB hit":"Page-table hit"};
  this.log("MMU","VA "+address+" → frame "+pfn+" + "+offset+" = PA "+this.lastTranslation.physical,p.pid);return true;
 }
 unlock(p,name){
  const l=this.locks[name];if(!l||l.owner!==p.pid){this.log("LOCK","Release rejected: not owner",p.pid);return;}
  l.owner=null;this.log("LOCK","Released "+name,p.pid);
  while(l.wait.length){const q=this.p(l.wait.shift());if(q.state!=="Blocked")continue;l.owner=q.pid;this.log("LOCK","Ownership transferred atomically to P"+q.pid,q.pid);this.enqueue(q,"mutex "+name+" acquired");break;}
 }
 exit(p,aborted=false){
  if(p.state==="Terminated")return;
  this.ready=this.ready.filter(id=>id!==p.pid);if(this.current===p.pid)this.current=null;
  this.disk.queue=this.disk.queue.filter(r=>r.pid!==p.pid);
  for(const l of Object.values(this.locks))l.wait=l.wait.filter(id=>id!==p.pid);
  for(const [name,l] of Object.entries(this.locks))if(l.owner===p.pid)this.unlock(p,name);
  for(const f of this.frames)if(f.pid===p.pid){f.pid=null;f.vpn=null;f.loaded=0;f.used=0;}
  this.tlb=this.tlb.filter(e=>e.pid!==p.pid);p.pages={};p.fds={};p.finish=this.time+(aborted?0:1);this.stats[aborted?"aborted":"completed"]++;
  this.transition(p,"Terminated",aborted?"aborted by recovery":"exit; frames, descriptors and mutexes released");
  const parent=p.ppid===null?null:this.p(p.ppid);
  if(parent&&parent.state==="Blocked"&&parent.waitingChild===p.pid){parent.waitingChild=null;parent.reaped.push(p.pid);parent.sysret=p.pid;this.log("PROC","Child P"+p.pid+" exited; wait returns "+p.pid,parent.pid);this.enqueue(parent,"child exit notification");}
 }
 deny(p,reason){p.result=reason;this.stats.denied++;this.log("PROTECT",reason,p.pid);}
 syscall(p,instr){
  const {name,arg}=instr;this.stats.syscalls++;p.result="";this.log("TRAP","user → kernel: "+name+"()",p.pid);p.pc++;
  if(name==="exit"){this.exit(p);return;}
  if(name==="getpid"){p.sysret=p.pid;this.log("PROC","getpid returned "+p.pid,p.pid);return;}
  if(name==="fork"){
   const child={pid:this.processes.length+1,ppid:p.pid,children:[],reaped:[],waitingChild:null,sysret:0,name:p.name+" child",arrival:this.time+1,program:clone(arg.childProgram),role:p.role,state:"New",pc:0,acc:p.acc,wait:0,start:null,finish:null,cpu:0,faults:0,reason:"fork: awaiting admission",fds:clone(p.fds),pages:{},lastRead:"",result:"fork returns 0",switches:0};
   this.processes.push(child);p.children.push(child.pid);p.sysret=child.pid;this.log("PROC","fork created P"+child.pid+" (PPID "+p.pid+"); parent return "+child.pid+", child return 0; descriptors inherited",p.pid);return;
  }
  if(name==="wait"){
   const child=p.children.map(id=>this.p(id)).find(c=>!p.reaped.includes(c.pid)&&c.state==="Terminated")||p.children.map(id=>this.p(id)).find(c=>!p.reaped.includes(c.pid));
   if(!child){p.sysret=-1;this.deny(p,"ECHILD: no unreaped child");return;}
   if(child.state==="Terminated"){p.reaped.push(child.pid);p.sysret=child.pid;this.log("PROC","wait reaped P"+child.pid,p.pid);}
   else{p.waitingChild=child.pid;this.log("PROC","wait blocks for child P"+child.pid,p.pid);this.block(p,"wait for child P"+child.pid);}return;
  }
  if(name==="open"){
   const f=this.files.find(f=>f.path===arg.path);
   if(!f){this.deny(p,"ENOENT: file not found");return;}
   if((arg.mode.includes("w")&&f.owner!==p.name)||(!f.publicRead&&f.owner!==p.name)){this.deny(p,"EACCES: "+arg.path);return;}
   let fd=3;while(p.fds[fd])fd++;p.fds[fd]={inode:f.inode,mode:arg.mode,path:f.path};p.result="fd="+fd;this.log("FS","open "+f.path+" → fd "+fd+" → inode "+f.inode,p.pid);return;
  }
  if(name==="read"||name==="write"){
   const fd=name==="read"?arg:arg.fd;const descriptor=p.fds[fd];
   if(!descriptor||!descriptor.mode.includes(name==="read"?"r":"w")){this.deny(p,"EBADF: "+fd);return;}
   const file=this.files.find(f=>f.inode===descriptor.inode);this.request(p,name,file.track,{inode:file.inode,data:name==="write"?String(arg.data):""});return;
  }
  if(name==="close"){if(!p.fds[arg]){this.deny(p,"EBADF: "+arg);return;}delete p.fds[arg];this.log("FS","close fd "+arg,p.pid);return;}
  if(name==="lock"){const l=this.locks[arg];if(!l)return;if(l.owner===null){l.owner=p.pid;this.log("LOCK","Acquired "+arg,p.pid);}else{l.wait.push(p.pid);this.log("LOCK","Waiting on "+arg+" held by P"+l.owner,p.pid);this.block(p,"mutex "+arg);}return;}
  if(name==="unlock"){this.unlock(p,arg);return;}
 }
 waitEdges(){return Object.entries(this.locks).flatMap(([resource,l])=>l.owner===null?[]:l.wait.map(pid=>({from:pid,to:l.owner,resource})));}
 cycle(){
  const edges=this.waitEdges(),visiting=new Set(),visited=new Set(),path=[];
  function visit(pid){if(visiting.has(pid))return path.slice(path.indexOf(pid)).concat(pid);if(visited.has(pid))return null;visiting.add(pid);path.push(pid);for(const e of edges.filter(e=>e.from===pid)){const c=visit(e.to);if(c)return c;}path.pop();visiting.delete(pid);visited.add(pid);return null;}
  for(const p of this.processes){const c=visit(p.pid);if(c)return c;}return null;
 }
 status(){
  if(this.processes.every(p=>p.state==="Terminated"))return "Complete";
  if(this.current===null&&!this.ready.length&&!this.disk.active&&!this.disk.queue.length&&!this.processes.some(p=>p.state==="New"))return this.cycle()?"Deadlocked":"Stalled";
  return "Running";
 }
 step(){
  if(["Complete","Deadlocked","Stalled"].includes(this.status()))return false;
  this.completeDisk();this.admit();this.dispatch();
  if(this.processes.every(p=>p.state==="Terminated"))return false;
  for(const pid of this.ready)this.p(pid).wait++;
  let ran=null,label="idle";this.mode="Idle";
  if(this.current!==null){
   const p=this.p(this.current),instr=p.program[p.pc];ran=p.pid;p.cpu++;this.slice++;this.stats.cpuBusy++;
   if(!instr){this.mode="Kernel";this.stats.kernelTicks++;this.exit(p);label="exit";}
   else if(instr.op==="sys"){this.mode="Kernel";this.stats.kernelTicks++;label=instr.name+"()";this.syscall(p,instr);}
   else if(instr.op==="cpu"){
    if(this.access(p,instr.address)){this.mode="User";this.stats.userTicks++;p.pc++;label="execute";}
    else{this.mode="Kernel";this.stats.kernelTicks++;label="page fault";}
   }else{this.mode="User";this.stats.userTicks++;if(instr.op==="load")p.acc=this.counter;else if(instr.op==="increment")p.acc++;else if(instr.op==="store")this.counter=p.acc;p.pc++;label=instr.op+" · acc="+p.acc;this.log("CPU",label+" / shared="+this.counter,p.pid);}
   if(this.current===p.pid&&this.config.policy==="RR"&&this.slice>=this.config.quantum&&this.ready.length){this.log("TIMER","Quantum expired: timer interrupt → preempt",p.pid);this.stats.interrupts++;this.enqueue(p,"timer preemption");this.current=null;}
  }
  this.startDisk();const active=this.disk.active;if(active){active.remaining--;this.disk.busy++;}
  this.timeline.push({t:this.time,pid:ran,mode:this.mode,label,disk:active?active.pid:null});if(this.timeline.length>1000)this.timeline.shift();
  this.time++;return true;
 }
 recover(pid){if(!this.cycle()||!this.cycle().includes(pid))return false;this.log("RECOVERY","Terminate P"+pid+" to break circular wait",pid);this.exit(this.p(pid),true);return true;}
 run(limit=2500){for(let i=0;i<limit&&this.step();i++);return this.metrics();}
 metrics(){
  const done=this.processes.filter(p=>p.finish!==null&&p.reason.startsWith("exit")),avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
  return {status:this.status(),ticks:this.time,cpu:this.time?100*this.stats.cpuBusy/this.time:0,io:this.time?100*this.disk.busy/this.time:0,avgWait:avg(done.map(p=>p.wait)),avgTurn:avg(done.map(p=>p.finish-p.arrival)),avgResponse:avg(done.map(p=>p.start-p.arrival)),throughput:this.time?done.length/this.time:0,completed:done.length,aborted:this.stats.aborted,faults:this.stats.pageFaults,switches:this.stats.contextSwitches,seek:this.disk.movement,counter:this.counter};
 }
 assertInvariants(){
  const running=this.processes.filter(p=>p.state==="Running");if(running.length>1||(running[0]?.pid??null)!==this.current)throw Error("CPU ownership");
  if(new Set(this.ready).size!==this.ready.length||this.processes.some(p=>(p.state==="Ready")!==this.ready.includes(p.pid)))throw Error("Ready queue");
  for(const f of this.frames)if(f.pid!==null&&this.p(f.pid).pages[f.vpn]!==f.id)throw Error("Frame reverse mapping");
  for(const p of this.processes){for(const [vpn,pfn] of Object.entries(p.pages)){const f=this.frames[pfn];if(f.pid!==p.pid||f.vpn!==+vpn)throw Error("Page table mapping");}if(p.state==="Terminated"&&(Object.keys(p.pages).length||Object.keys(p.fds).length))throw Error("Exit resource leak");}
  for(const l of Object.values(this.locks)){if(l.owner!==null&&this.p(l.owner).state==="Terminated")throw Error("Terminated mutex owner");for(const id of l.wait)if(this.p(id).state!=="Blocked")throw Error("Mutex queue");}
  if(this.stats.cpuBusy!==this.stats.userTicks+this.stats.kernelTicks||this.stats.cpuBusy>this.time||this.disk.busy>this.time)throw Error("Accounting");
  return true;
 }
}
return {Kernel,scenarioInfo,PAGE,workload,cpu,call,mk};
});
