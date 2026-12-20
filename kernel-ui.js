"use strict";
(() => {
const {Kernel,scenarioInfo,PAGE}=SimX;
const $=id=>document.getElementById(id);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(x,n=1)=>x===null||x===undefined?"—":Number(x).toFixed(n);
const colors=["#91c3ff","#a8a0ff","#65e0c0","#f0c47d","#ff9fbd","#b4e48c"];
const color=pid=>pid===null?"#8797af":colors[(pid-1)%colors.length];
const style=pid=>' style="--pc:'+color(pid)+'"';
const pidText=pid=>pid===null?"Idle":"P"+pid;
const chip=(pid,label)=>'<span class="chip"'+style(pid)+'>'+esc(label??pidText(pid))+'</span>';
const state=p=>'<span class="state '+esc(p.state.toLowerCase())+'">'+esc(p.state)+'</span>';
const empty=(s="None")=>'<span class="empty">'+esc(s)+'</span>';
const tag=(s,c="")=>'<span class="tag '+c+'">'+esc(s)+'</span>';
const panel=(title,sub,body,badge="")=>'<section class="panel"><div class="panel-head"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div>'+badge+'</div>'+body+'</section>';
const grid=(a,b)=>'<div class="grid2">'+a+b+'</div>';
const metric=(label,value,sub,cls="")=>'<div class="metric '+cls+'"><label>'+esc(label)+'</label><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></div>';
const metrics=items=>'<div class="metrics">'+items.map(x=>metric(...x)).join("")+'</div>';
const table=(headers,rows)=>'<div class="table-wrap"><table class="data"><thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const callout=(heading,body,cls="")=>'<div class="callout '+cls+'"><strong>'+esc(heading)+'</strong> · '+esc(body)+'</div>';
const block=(label,value,desc="")=>'<div class="info-block"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong>'+(desc?'<p>'+esc(desc)+'</p>':"")+'</div>';
const subgrid=items=>'<div class="subgrid">'+items.map(x=>block(...x)).join("")+'</div>';
const procLabel=p=>chip(p.pid,"P"+p.pid+" "+p.name);
const titleMap={overview:["System overview","Observe how the kernel coordinates the CPU, memory, processes, and I/O devices."],process:["Process management & CPU","Inspect process control blocks, scheduling, dispatch and context switches."],memory:["Virtual memory","Follow virtual addresses through the MMU, page tables, TLB and physical frames."],io:["I/O & file system","Trace system calls, file descriptors, protection checks, disk queues and interrupts."],sync:["Synchronization & deadlock","Observe mutual exclusion, blocking, race conditions and circular wait."],experiments:["Experiment laboratory","Compare kernel policies using identical workloads and measurable outcomes."],guide:["Operating systems concept guide","Connect the live model to core CSE 323 topics and prepare a defensible demonstration."]};
let k,view="overview",timer=null,chosen=1,results=null,limit=false;
const content=$("content");
function config(){return {scenario:$("scenario").value,policy:$("policy").value,quantum:$("quantum").value,frames:$("frames").value,replacement:$("replacement").value,diskPolicy:$("diskPolicy").value};}
function stop(){if(timer!==null){clearInterval(timer);timer=null;}}
function init(scenarioChange=false){
 stop();limit=false;results=null;chosen=1;
 if(scenarioChange){const s=$("scenario").value;$("policy").value="RR";$("quantum").value=["race","mutex","deadlock"].includes(s)?"1":"2";$("frames").value=s==="paging"?"3":"4";}
 k=new Kernel(config());
 $("quantum").value=k.config.quantum;$("frames").value=k.config.frames;
 $("scenarioGoal").textContent=scenarioInfo[k.scenario].goal;$("scenarioDescription").textContent=scenarioInfo[k.scenario].description;
 $("configSummary").textContent=k.config.policy+" · "+k.config.quantum+" tick quantum · "+k.config.frames+" frames · "+k.config.replacement+" · disk "+k.config.diskPolicy;
 render();
}
function pulse(){
 if(k.time>=2500){limit=true;stop();render();return;}
 const advanced=k.step();k.assertInvariants();
 if(!advanced||["Complete","Deadlocked","Stalled"].includes(k.status()))stop();
 render();
}
function start(){if(timer!==null){stop();render();return;}if(limit||["Complete","Deadlocked","Stalled"].includes(k.status()))return;timer=setInterval(pulse,+$("speed").value);pulse();}
function nav(id){if(!titleMap[id])return;view=id;document.querySelectorAll("[data-view]").forEach(b=>{const yes=b.dataset.view===id;b.classList.toggle("active",yes);b.setAttribute("aria-current",yes?"page":"false");});$("viewTitle").textContent=titleMap[id][0];$("crumb").textContent=titleMap[id][0];$("viewSub").textContent=titleMap[id][1];render();}
function queue(label,list){return '<div class="queue"><div class="queue-title">'+esc(label)+'</div><div class="chips">'+(list.length?list.map(p=>procLabel(p)).join(""):empty())+'</div></div>';}
function queues(){return '<div class="queues">'+queue("NEW",k.processes.filter(p=>p.state==="New"))+queue("READY",k.ready.map(id=>k.p(id)))+queue("RUNNING",k.current===null?[]:[k.p(k.current)])+queue("BLOCKED",k.processes.filter(p=>p.state==="Blocked"))+queue("EXIT",k.processes.filter(p=>p.state==="Terminated"))+'</div>';}
function kernelMap(){
 const cpu=k.current===null?"No process dispatched":pidText(k.current)+" · "+k.p(k.current).name;
 const occupied=k.frames.filter(f=>f.pid!==null).length;
 const mode=k.timeline.at(-1)?.mode??"Idle";
 const node=(head,sub,mini,cls="")=>'<div class="map-node '+cls+'"><b>'+esc(head)+'</b><small>'+esc(sub)+'</small><div class="mini">'+esc(mini)+'</div></div>';
 return '<div class="kernel-map">'+node("User programs","Processes & address spaces",k.processes.filter(p=>p.state!=="Terminated").length+" live / "+k.processes.length+" total")+'<div class="map-arrow">⇄</div>'+node("CPU core","Execution · last tick "+mode,cpu,k.current!==null?"on":"")+'<div class="map-divider">↕ SYSTEM CALLS · TRAPS · INTERRUPTS ↕</div>'+node("Kernel","Privileged resource manager","Scheduler / MMU / VFS / driver","full")+'<div class="map-divider">↕ ALLOCATE · TRANSLATE · SCHEDULE ↕</div>'+node("Physical memory","MMU and frame pool",occupied+" / "+k.frames.length+" resident frames",occupied?"on":"")+'<div class="map-arrow">⇄</div>'+node("Disk controller","Asynchronous I/O",k.disk.active?pidText(k.disk.active.pid)+" · "+k.disk.active.kind:"Device idle",k.disk.active?"on":"")+'</div>';
}
function timeline(){
 const ts=k.timeline.slice(-25);
 const row=(label,type)=>'<div class="timeline-row"><span class="timeline-label">'+label+'</span><div class="track">'+(ts.length?ts.map(t=>{const pid=type==="cpu"?t.pid:t.disk;return '<div class="tick '+(type==="cpu"&&t.mode==="Kernel"?"kernel":"")+'"'+style(pid)+' title="'+esc("t="+t.t+" "+(type==="cpu"?t.mode+" "+t.label:pidText(pid)))+'">'+(pid===null?"—":pidText(pid))+'<small>'+t.t+'</small></div>';}).join(""):empty("Start the clock to collect a timeline"))+'</div></div>';
 return '<div class="timeline">'+row("CPU","cpu")+row("Disk","disk")+'</div><div class="legend">'+k.processes.map(p=>'<span><i style="background:'+color(p.pid)+'"></i>'+esc(pidText(p.pid)+" "+p.name)+'</span>').join("")+'<span><i style="background:#edc37c"></i>Kernel CPU tick</span></div>';
}
function log(filter=()=>true,max=80){
 const events=k.events.filter(filter).slice(-max).reverse();
 return '<div class="log">'+(events.length?events.map(e=>'<div class="log-line '+esc(e.type.toLowerCase())+'"><span class="time">T+'+e.t+'</span><span class="kind">'+esc(e.type)+'</span><span class="pid">'+(e.pid===null?"—":"P"+e.pid)+'</span><span>'+esc(e.message)+'</span></div>').join(""):empty("No events yet. Run or step the kernel."))+'</div>';
}
function processTable(){
 return table(["Process","PPID","State","Arrival","PC / instr.","CPU ticks","Ready wait","Response","Turnaround","Reason"],k.processes.map(p=>[procLabel(p),p.ppid===null?"—":"P"+p.ppid,state(p),p.arrival,p.pc+" / "+p.program.length,p.cpu,p.wait,p.start===null?"—":p.start-p.arrival,p.finish===null?"—":p.finish-p.arrival,esc(p.reason)]));
}
function overview(){
 const m=k.metrics(),n=k.frames.filter(f=>f.pid!==null).length;
 return metrics([["CPU utilization",fmt(m.cpu)+"%","User + kernel execution","accent"],["Resident memory",n+" / "+k.frames.length,"Allocated physical frames"],["Ready / blocked",k.ready.length+" / "+k.processes.filter(p=>p.state==="Blocked").length,"Shared process state"],["Page faults",k.stats.pageFaults,k.stats.interrupts+" total interrupts","warn"]])+grid(panel("Kernel architecture","One shared model: subsystems interact on the same clock.",kernelMap(),tag("LIVE")),panel("Process lifecycle","New → Ready → Running → Blocked → Ready → Exit",queues(),tag(k.status(),k.status()==="Deadlocked"?"bad":"good")))+panel("CPU and device execution","Compare parallel activity over the most recent 25 simulated ticks.",timeline())+panel("Process control table","All subsystem activity is attributed to a real simulated process.",processTable())+panel("Kernel event trace","Newest events first: inspect state changes, traps, faults, and interrupts.",log());
}
function describe(i){if(i.op==="cpu")return "LOAD [virtual "+i.address+"]";if(i.op==="sys")return i.name+"("+ (i.arg===undefined?"":typeof i.arg==="object"?JSON.stringify(i.arg):String(i.arg))+")";return i.op==="load"?"LOAD shared counter → ACC":i.op==="increment"?"ADD ACC, 1":"STORE ACC → shared counter";}
function processes(){
 const p=k.p(chosen)||k.processes[0],m=k.metrics();
 return metrics([["Dispatches",k.stats.dispatches,"Ready → Running"],["Context switches",k.stats.contextSwitches,"Different PCB restored"],["Average ready wait",m.avgWait===null?"—":fmt(m.avgWait)+" ticks","Completed processes"],["Average turnaround",m.avgTurn===null?"—":fmt(m.avgTurn)+" ticks","Finish minus arrival"]])+panel("Process control blocks","Select a process to inspect its saved state and instruction stream.",processTable()+'<div class="chips" style="margin-top:12px">'+k.processes.map(x=>'<button data-pid="'+x.pid+'"'+(x.pid===p.pid?' class="primary"':'')+'>'+esc("Inspect P"+x.pid+" · "+x.name)+'</button>').join("")+'</div>')+grid(panel("PCB · P"+p.pid+" "+p.name,"Process metadata preserved across dispatches.",subgrid([["State",p.state,p.reason],["Program counter",p.pc,"Next instruction index"],["Accumulator",p.acc,"Saved logical CPU register"],["Dispatch count",p.switches,"Includes redispatches"],["Arrival / finish",p.arrival+" / "+(p.finish??"—")],["Page faults",p.faults,"Per-process fault count"],["Parent PID",p.ppid===null?"—":"P"+p.ppid,"Child processes: "+(p.children.join(", ")||"none")],["System call return",p.sysret??"—","fork / getpid / wait result"]]),tag("PID "+p.pid)),panel("Program instructions","A workload is a reproducible sequence of modeled user operations and system calls.",'<div class="instruction-list">'+p.program.map((i,n)=>'<div class="instruction '+(n===p.pc?"now":n<p.pc?"done":"")+'"><span>'+n+'</span><span>'+esc(describe(i))+'</span></div>').join("")+'</div>'))+panel("CPU scheduling trace","The configured scheduler chooses from the shared ready queue.",timeline()+callout("Scheduling semantics","RR preempts at quantum expiry when another process is ready; FCFS runs until blocking or exit; SJF estimates the next user burst from the known instruction stream."))+panel("Dispatcher and interrupts","Actual state changes and context-save/restore events.",log(e=>["STATE","CONTEXT","TIMER","IRQ","TRAP","PROC"].includes(e.type)));
}
function memory(){
 const t=k.lastTranslation,occ=k.frames.filter(f=>f.pid!==null).length;
 const frames='<div class="frames">'+k.frames.map(f=>'<div class="frame"'+style(f.pid)+'><small>FRAME '+f.id+'</small><strong>'+esc(f.pid===null?"Free":"P"+f.pid+" · V"+f.vpn)+'</strong><span>'+ (f.pid===null?"Unmapped":esc(f.id*PAGE+" – "+((f.id+1)*PAGE-1)))+'</span></div>').join("")+'</div>';
 const tr=t?'<div class="trans">'+[["Virtual address",t.address],["VPN / offset",t.vpn+" / "+t.offset],["Physical address",t.physical??"Not present"]].map(x=>'<div class="trans-box"><small>'+esc(x[0])+'</small><strong>'+esc(x[1])+'</strong></div>').join("")+'</div>'+callout(t.result,"P"+t.pid+(t.pfn===null?" has no valid page-table entry. The kernel blocks it and queues disk I/O.":" maps virtual page "+t.vpn+" to physical frame "+t.pfn+"; PA = "+t.pfn+" × "+PAGE+" + "+t.offset+"."),t.pfn===null?"warn":""):empty("No memory reference yet. Choose the multiprogramming or memory scenario and step.");
 const pts=k.processes.flatMap(p=>Object.entries(p.pages).map(([vpn,pfn])=>[procLabel(p),vpn,pfn,"Present",pfn*PAGE]));
 return metrics([["Physical capacity",k.frames.length*PAGE+" B","256-byte frames"],["Resident pages",occ+" / "+k.frames.length,"Demand paging"],["Page faults",k.stats.pageFaults,k.stats.evictions+" evictions","warn"],["TLB hits",k.stats.tlbHits,k.stats.refs+" reference attempts","accent"]])+grid(panel("Physical frame allocation","Each colored frame belongs to exactly one process address space.",frames+callout("Replacement: "+k.config.replacement,"FIFO evicts the earliest loaded frame. LRU evicts the least recently referenced frame. Global replacement; all modeled pages are clean.")),panel("MMU address translation","Virtual address = VPN × page size + offset. Page size is 256 bytes.",tr,tag("LAST ACCESS")))+grid(panel("Process page tables","Only present mappings are listed; absent entries cause page faults.",pts.length?table(["Process","VPN","PFN","Valid","Frame base"],pts):empty("No resident mappings")),panel("Translation lookaside buffer","Four-entry cache; flushed on a switch to a different process.",k.tlb.length?table(["Process","VPN","PFN"],k.tlb.map(e=>[chip(e.pid),e.vpn,e.pfn])):empty("TLB empty")))+panel("Fault, load and eviction trace","Page-fault traps queue I/O; completion wakes the process, which retries the instruction.",log(e=>["FAULT","MMU","I/O","IRQ"].includes(e.type)));
}
function io(){
 const a=k.disk.active;
 const active=a?subgrid([["Active request",pidText(a.pid)+" "+a.kind],["Target track",a.track],["Remaining service",a.remaining+" ticks"],["Movement accumulated",k.disk.movement+" tracks"]])+'<div class="progress"><i style="width:'+ Math.round(100*(a.duration-a.remaining)/a.duration)+'%"></i></div>':empty("Controller idle");
 const descriptors=k.processes.flatMap(p=>Object.entries(p.fds).map(([fd,d])=>[procLabel(p),fd,d.inode,esc(d.mode),esc(d.path)]));
 return metrics([["Disk head",k.disk.head,"Current completed track"],["I/O completions",k.disk.completed,"Device IRQ events"],["System calls",k.stats.syscalls,"User → kernel traps"],["Access rejection",k.stats.denied,"Permission or descriptor check","warn"]])+grid(panel("Device controller","Single asynchronous disk; "+k.config.diskPolicy+" request selection.",active+callout("Service model","A request takes 2 + ceil(head movement / 30) ticks. CPU execution can overlap disk service.")),panel("Pending I/O requests","Page faults, file reads and writes share this device queue.",k.disk.queue.length?table(["Request","Process","Kind","Track"],k.disk.queue.map(r=>[r.id,chip(r.pid),esc(r.kind),r.track])):empty("No pending requests")))+panel("Inodes & file permissions","Simulated VFS: open checks ownership and access mode, and returns a process-local descriptor.",table(["Path","Inode","Owner","Permissions","Track","Stored contents"],k.files.map(f=>[esc(f.path),f.inode,esc(f.owner),f.publicRead?"owner rw / others r":"owner rw / others —",f.track,'<span class="file-data">'+esc(f.data)+'</span>']))+callout("Protection boundary","Programs cannot access disk directly through their instruction stream; the kernel validates descriptors and access rights before queueing requests."))+panel("Open file descriptor tables","Descriptors are per-process and released on close or termination.",descriptors.length?table(["Process","FD","Inode","Mode","File"],descriptors):empty("No open descriptors"))+panel("System call & device interrupt trace","File operations return after validation or asynchronous I/O completion.",log(e=>["TRAP","PROTECT","FS","I/O","IRQ"].includes(e.type)));
}
function sync(){
 const cycle=k.cycle(),edges=k.waitEdges();
 const graph=edges.length?'<div class="graph">'+edges.map(e=>'<div class="edge">'+chip(e.from)+'<span class="arrow">waits for '+esc(e.resource)+'</span>'+chip(e.to)+'</div>').join("")+'</div>':empty("No wait-for edges");
 const recovery=cycle?callout("Circular wait detected",cycle.map(pidText).join(" → ")+". Abort a selected process to release its mutexes and wake a waiter.","danger")+'<div class="recovery">'+[...new Set(cycle)].map(id=>'<button data-recover="'+id+'">Abort P'+id+'</button>').join("")+'</div>':callout("No circular wait","The graph adds an edge from each blocked waiter to the current mutex owner.");
 const scenario=k.scenario;
 return metrics([["Shared counter",k.counter,["race","mutex"].includes(scenario)?"Expected final value: 2":"Counter experiment value","accent"],["Mutex owners",Object.values(k.locks).filter(l=>l.owner!==null).length,"Exclusive ownership"],["Blocked waiters",edges.length,"Wait-for graph edges"],["Deadlock",cycle?"Detected":"None","Wait-for cycle detection",cycle?"warn":""]])+grid(panel("Mutex ownership","Binary mutexes enforce mutual exclusion and block waiters.",table(["Mutex","Owner","Wait queue"],Object.entries(k.locks).map(([name,l])=>[esc(name),l.owner===null?empty("Free"):chip(l.owner),l.wait.length?l.wait.map(id=>chip(id)).join(" "):empty()]))),panel("Wait-for graph","An edge means a process is waiting for a mutex held by another.",graph+recovery,tag(cycle?"CYCLE":"ACYCLIC",cycle?"bad":"good")))+grid(panel("Critical section & race condition","A load–add–store sequence is not atomic.",table(["Worker","PCB accumulator","PC","State"],k.processes.map(p=>[procLabel(p),p.acc,p.pc,state(p)]))+callout("Experiment","Use the Race condition workload with RR quantum 1. Reset to Critical section and observe that the mutex-protected result is 2.")),panel("Four Coffman conditions","Why the opposing lock order can produce a deadlock.",'<div class="guide-item"><h3>Mutual exclusion</h3><p>A and B each have one owner.</p></div><div class="guide-item"><h3>Hold and wait</h3><p>A process may hold one mutex while requesting the other.</p></div><div class="guide-item"><h3>No preemption</h3><p>Ownership is not forcibly taken during ordinary execution.</p></div><div class="guide-item"><h3>Circular wait</h3><p>Opposing acquisition can form a wait-for cycle. The explicit abort operation is recovery, not ordinary scheduling.</p></div>'))+panel("Synchronization event trace","Watch acquire, block, transfer, timer preemption, and recovery.",log(e=>["LOCK","STATE","TIMER","RECOVERY","CPU"].includes(e.type)));
}
function compare(){
 stop();const opts={...k.config,scenario:k.scenario};
 const sets=[["CPU · RR",{policy:"RR"}],["CPU · FCFS",{policy:"FCFS"}],["CPU · SJF",{policy:"SJF"}],["Paging · FIFO",{replacement:"FIFO"}],["Paging · LRU",{replacement:"LRU"}],["Disk · FCFS",{diskPolicy:"FCFS"}],["Disk · SSTF",{diskPolicy:"SSTF"}]];
 results=sets.map(([name,delta])=>{const instance=new Kernel({...opts,...delta});const m=instance.run(2500);instance.assertInvariants();return {name,...m,status:m.status==="Running"?"Limit reached":m.status};});render();
}
function exportFile(){
 const data={model:"OS-SimX 2.0",scenario:k.scenario,configuration:k.config,metrics:k.metrics(),processes:k.processes,timeline:k.timeline,events:k.events,comparison:results};
 const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="OS-SimX-"+k.scenario+"-trace.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function experiment(){
 const m=k.metrics();
 const buttons='<div class="experiment-controls"><button id="compare" class="primary">Run policy comparison</button><button id="export">Export current trace (JSON)</button></div>';
 const rows=results?table(["Configuration","Status","Ticks","CPU %","Avg wait","Avg turnaround","Faults","Switches","Seek tracks","Counter"],results.map(r=>[esc(r.name),esc(r.status),r.ticks,fmt(r.cpu),fmt(r.avgWait),fmt(r.avgTurn),r.faults,r.switches,r.seek,r.counter])):empty("Run the comparison to produce measured results.");
 const bars=results?'<div class="bar-list">'+results.slice(0,3).map(r=>'<div class="bar-row"><span>'+esc(r.name)+'</span><div class="bar"><i style="width:'+Math.min(100,r.cpu)+'%"></i></div><strong>'+fmt(r.cpu)+'%</strong></div>').join("")+'</div>':empty("No comparison results yet.");
 return metrics([["Completion time",m.ticks+" ticks",m.status],["Average response",m.avgResponse===null?"—":fmt(m.avgResponse)+" ticks","Completed processes only"],["Throughput",fmt(m.throughput,3),"Completed processes / tick"],["Disk utilization",fmt(m.io)+"%","Device busy / elapsed","accent"]])+panel("Controlled policy experiment","Each row starts from the same workload and configuration, varying one policy at a time. The live kernel is unchanged.",buttons+rows+callout("Interpretation","Incomplete runs may be deadlocked or reach the 2,500-tick cap; average metrics use completed processes only. Do not treat a deadlocked run as a faster successful run.","warn"))+grid(panel("CPU utilization comparison","CPU busy ticks divided by elapsed ticks; higher utilization alone is not always better.",bars),panel("Measurement definitions","Use measured values when explaining trade-offs.",'<div class="guide-item"><h3>Waiting &amp; response</h3><p>Waiting = total ticks in the ready queue. Response = first dispatch − arrival.</p></div><div class="guide-item"><h3>Turnaround &amp; throughput</h3><p>Turnaround = normal exit − arrival. Throughput = normal completions / elapsed ticks.</p></div><div class="guide-item"><h3>Memory &amp; I/O</h3><p>Page faults count unsuccessful translation attempts. Seek distance is cumulative head movement. All durations use modeled ticks.</p></div>'));
}
function guide(){
 const items=[
 ["OS structure and execution modes","Run Multiprogrammed system. User instructions access memory; syscall/trap enters the kernel. The driver later raises an interrupt.","Why does a system call differ from a normal function call?"],
 ["Process lifecycle and PCB","Step admissions, dispatch, page-fault blocking, wakeup and exit. Inspect PC, accumulator, ready wait and descriptors.","What must be preserved during a context switch?"],
 ["Process creation and termination","Choose Parent and child processes. Inspect fork return values, PPID, inherited descriptors, a blocking wait and resumption after exit.","What does wait return to the parent after the child terminates?"],
 ["CPU scheduling","Run the same workload using RR, FCFS and SJF; compare response and waiting time. RR has quantum-dependent preemption.","Why can RR improve responsiveness while increasing switches?"],
 ["Main memory and virtual memory","Inspect VPN, offset, PTE, frame, TLB and page-fault I/O. Compare FIFO vs LRU with fewer frames.","What is the difference between a TLB miss and page fault?"],
 ["I/O and interrupts","Trace file reads, writes, the device queue and disk completion interrupts. CPU and disk timelines show overlap.","Why does asynchronous I/O improve utilization?"],
 ["File system and protection","Use File I/O and protection. Track fd → inode and compare an owner against an unauthorized guest.","Why is the open descriptor per process?"],
 ["Synchronization","Run Race condition and Critical section with quantum 1. Compare accumulator and shared data.","Why do load, increment and store need mutual exclusion?"],
 ["Deadlock","Run Deadlock and recovery with quantum 1. Explain the Coffman conditions; abort one process and resume.","Is a cycle sufficient in this single-instance mutex model?"],
 ["Performance evaluation","Use Experiments to vary a single policy and export the event trace.","Why must completed workloads be compared under the same assumptions?"]
 ];
 return panel("CSE 323 concept map","Standard core OS topics are represented here. The actual course rubric and syllabus should be confirmed with the instructor.",'<div class="guide-list">'+items.map(([h,b,q])=>'<div class="guide-item"><h3>'+esc(h)+'</h3><p>'+esc(b)+'</p><p><b>Discuss:</b> '+esc(q)+'</p></div>').join("")+'</div>')+panel("Suggested demonstration sequence","Focus on mechanisms and cross-subsystem cause and effect, not separate algorithm animations.",'<ol><li>Step the multiprogrammed scenario; show New → Ready → Running → Blocked.</li><li>Open Virtual memory at a fault, then I/O: observe the queued request. Step until IRQ and Ready.</li><li>Show File I/O and protection: valid open/read/write and denied access.</li><li>Run Race condition and Critical section: compare counter 1 vs 2.</li><li>Run Deadlock and recovery, inspect wait-for cycle, abort one process, finish.</li><li>Run controlled comparisons and export the event trace.</li></ol>'+callout("Scope and limitations","Single CPU, discrete simulated ticks, known instruction streams, modeled fork with designated child continuation and copied descriptor entries (no memory contents, COW or shared file offsets), simplified clean-page paging, no dirty writeback or real hardware, simplified permissions and disk latency. Context-switch and interrupt overhead are counted as events, not modeled as extra ticks. This is a model of OS behavior, not a bootable operating system."))+panel("Original algorithm laboratories","The Summer 2026 algorithm visualizers remain available as a separate historical component and complement the integrated simulation.",'<a href="algorithms.html">Open original CPU scheduling, memory allocation, Banker’s algorithm, disk scheduling and benchmark labs ↗</a>');
}
function render(){
 const status=k.status();$("clock").textContent="T+"+String(k.time).padStart(3,"0");$("runStatus").textContent=limit?"Tick limit reached":status==="Running"?(timer===null?(k.time?"Paused":"Ready to run"):"Running"):status;
 $("run").textContent=timer===null?"▶ Run":"Ⅱ Pause";const terminal=limit||["Complete","Deadlocked","Stalled"].includes(status);$("run").disabled=terminal;$("step").disabled=terminal||timer!==null;
 const oldScroll=[...content.querySelectorAll(".table-wrap,.track,.instruction-list,.log")].map(el=>[el.scrollLeft,el.scrollTop]);
 const views={overview,process:processes,memory,io,sync,experiments:experiment,guide};
 content.innerHTML=(limit?callout("Simulation stopped","The 2,500-tick safety limit was reached. Reset or change policies.","warn"):"")+(k.cycle()&&view!=="sync"?'<div class="callout danger" style="margin-bottom:15px"><strong>Deadlock detected.</strong> '+esc(k.cycle().map(pidText).join(" → "))+' <button data-jump="sync" style="margin-left:8px">Inspect &amp; recover</button></div>':"")+views[view]();
 [...content.querySelectorAll(".table-wrap,.track,.instruction-list,.log")].forEach((el,i)=>{if(oldScroll[i]){el.scrollLeft=oldScroll[i][0];el.scrollTop=oldScroll[i][1];}});
}
$("nav").addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(b)nav(b.dataset.view);});
$("run").addEventListener("click",start);$("step").addEventListener("click",pulse);$("reset").addEventListener("click",()=>init());$("apply").addEventListener("click",()=>init());$("scenario").addEventListener("change",()=>init(true));$("speed").addEventListener("change",()=>{if(timer!==null){stop();timer=setInterval(pulse,+$("speed").value);}});
content.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.jump)nav(b.dataset.jump);else if(b.dataset.pid){chosen=+b.dataset.pid;render();}else if(b.dataset.recover){k.recover(+b.dataset.recover);k.assertInvariants();render();}else if(b.id==="compare")compare();else if(b.id==="export")exportFile();});
init();
})();
