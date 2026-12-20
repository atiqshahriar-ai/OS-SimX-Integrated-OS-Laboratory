"use strict";
/* A dependency-free DOM-adapter smoke test. It checks application event wiring and
 * generated markup, not real browser layout or actual download behavior. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const SimX=require("../kernel");
const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
const source=fs.readFileSync(path.join(__dirname,"../kernel-ui.js"),"utf8");
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
const defaultValues={scenario:"mixed",policy:"RR",quantum:"2",frames:"4",replacement:"LRU",diskPolicy:"FCFS",speed:"350"};
const el={};
for(const id of ids)el[id]={id,value:defaultValues[id]||"",innerHTML:"",textContent:"",disabled:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},querySelectorAll(){return [];}};
const navs=["overview","process","memory","io","sync","experiments","guide"].map(view=>({dataset:{view},classList:{toggle(){}},setAttribute(){}}));
let interval=null;
const ctx={SimX,document:{getElementById:id=>el[id],querySelectorAll:()=>navs},setInterval:fn=>{interval=fn;return 1;},clearInterval:()=>{interval=null;},setTimeout,console};
vm.runInNewContext(source,ctx);
function click(id){el[id].listeners.click({});}
function view(v){el.nav.listeners.click({target:{closest:()=>navs.find(x=>x.dataset.view===v)}});}
function action(dataset,id=""){el.content.listeners.click({target:{closest:()=>({dataset,id})}});}
function scenario(s){el.scenario.value=s;el.scenario.listeners.change({});}
function step(n){for(let i=0;i<n;i++)click("step");}
assert(el.content.innerHTML.includes("Kernel architecture"));
step(4);assert.equal(el.clock.textContent,"T+004");
for(const v of navs.map(x=>x.dataset.view)){view(v);assert(el.content.innerHTML.length>200);}
view("process");action({pid:"2"});assert(el.content.innerHTML.includes("PCB · P2"));
view("experiments");action({},"compare");assert(el.content.innerHTML.includes("CPU · SJF"));assert(el.content.innerHTML.includes("Disk · SSTF"));
scenario("race");view("sync");step(8);assert.equal(el.runStatus.textContent,"Complete");assert(el.content.innerHTML.includes("<strong>1</strong>"));
scenario("mutex");view("sync");click("run");for(let i=0;i<30&&interval;i++)interval();assert.equal(el.runStatus.textContent,"Complete");assert(el.content.innerHTML.includes("<strong>2</strong>"));
scenario("deadlock");step(4);assert.equal(el.runStatus.textContent,"Deadlocked");assert(el.content.innerHTML.includes("Circular wait detected"));action({recover:"1"});step(4);assert.equal(el.runStatus.textContent,"Complete");
scenario("lifecycle");view("process");step(4);assert(el.content.innerHTML.includes("Parent child"));
scenario("paging");el.frames.value="3";click("apply");view("memory");step(3);assert(el.content.innerHTML.includes("MMU address translation"));
console.log("PASS UI adapter: initialization, navigation, config, step, run, process selection, comparison, scenario changes, deadlock recovery");
