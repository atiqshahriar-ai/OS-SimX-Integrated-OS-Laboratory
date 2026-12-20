# OS-SimX 2.0 — Integrated Operating Systems Laboratory

**CSE 323 · Operating System Design · Fall 2026**

OS-SimX is an educational, browser-based **operating system resource management model**. Version 2.0 extends the Summer 2026 OS-SimX algorithm-visualization project with a deterministic, integrated kernel simulation. It demonstrates how OS mechanisms interact: a process can execute a memory reference, fault into the kernel, block for disk I/O, receive an interrupt, re-enter the ready queue and resume the instruction.

This is not a bootable operating system or a real kernel running machine code. It is an executable model of core OS behavior intended for coursework and demonstrations.

## Launch

- [Fall 2026 GitHub Pages (after deployment)](https://atiqshahriar-ai.github.io/OS-SimX-Integrated-OS-Laboratory/)
- Locally: open `index.html` in a modern JavaScript-enabled browser, or serve the project:

```sh
python3 -m http.server 8080
```

Open http://127.0.0.1:8080/. No backend, database or external library is required. Python is optional.

## What is new in version 2.0?

| OS topic | Executable mechanism |
|---|---|
| Process management | New/Ready/Running/Blocked/Terminated, PCB, saved PC and accumulator, modeled fork/getpid/wait/exit, parent/child IDs and descriptor inheritance |
| CPU scheduling | One CPU, shared ready queue, Round Robin with timer preemption, FCFS, non-preemptive SJF, context-switch accounting |
| Privilege and system calls | User instruction vs kernel trap, validation, open/read/write/close, getpid/fork/wait/exit, protection failures |
| Virtual memory | Per-process page tables, 256-byte pages, global physical frame pool, VPN/offset/PFN translation, 4-entry TLB, demand paging, FIFO/LRU eviction |
| I/O subsystem | Shared asynchronous disk queue, FCFS/SSTF device selection, modeled seek latency, completion interrupt and process wakeup |
| File system | Simulated inode table, per-process descriptors, ownership and permission checks, read/write data effects, close and cleanup |
| Synchronization | Shared counter race, binary mutex, blocking acquisition, atomic ownership transfer, wait-for graph |
| Deadlock | Opposite lock order, cycle detection for single-instance mutexes, explicit recovery by aborting a participant |
| Performance analysis | CPU and I/O timeline, utilization, wait/response/turnaround, throughput, page faults, context switches, seek movement, controlled comparisons and JSON trace export |

## Architecture

```text
User program instructions / PCB
        │ user execution, system calls, page faults
        ▼
Simulation kernel (kernel.js)
 ├── Process state + ready queue ── CPU scheduler
 ├── MMU / TLB / page table ─────── frame pool
 ├── File descriptors / inodes ──── permission check
 ├── Mutexes / wait-for graph ───── synchronization
 └── I/O queue / controller ─────── disk ── completion IRQ
        │ shared digital clock, events and metrics
        ▼
Responsive laboratory UI (index.html, kernel-ui.js, kernel-ui.css)
```

The kernel owns all process and resource state. Each simulated tick completes ready disk events, admits processes, dispatches a ready process if needed, accounts for ready waiting, performs one CPU operation, and advances the device independently. The UI reads the same authoritative kernel state in every view. The policy comparison runs separate fresh instances of the same workload.

## Workload scenarios

| Scenario | What the demonstration should show |
|---|---|
| Multiprogrammed system | Concurrent CPU and disk activity; page faults, I/O blocking, interrupts, permission check, cleanup |
| Parent and child processes | Parent creates child; descriptor inherited; explicit wait blocks parent until child exits |
| Virtual memory pressure | Missing page-table entry, disk page-in, mapping, replacement and retry |
| File I/O and protection | Public read, owner write/read, unauthorized guest denial |
| Race condition | RR quantum 1: unprotected load/increment/store loses an update (counter = 1) |
| Critical section | RR quantum 1: same workload with mutex (counter = 2) |
| Deadlock and recovery | RR quantum 1: two opposite lock orders produce P1 → P2 → P1; abort one participant and resume |

## How to use

1. Choose a workload and click **Step +1** to examine a transition, or **Run** to animate the system.
2. Switch among the seven views; simulation state is shared.
3. Expand **Kernel configuration** and apply a new policy, quantum, frame count, replacement or disk policy. Applying configuration resets the workload.
4. Inspect process registers, memory mappings, file descriptors, event trace and CPU/disk timeline.
5. Use **Experiments → Run policy comparison** to vary one policy at a time from the current configuration and export the current trace as JSON.
6. Use **Original algorithm labs** to access the preserved Summer 2026 visualizers. They are a separate legacy simulation, not the new integrated kernel.

## Original project and provenance

- Original baseline: [OS-SimX Summer 2026 repository](https://github.com/atiqshahriar-ai/OS-SimX-Interactive-Operating-System-Resource-Management-Performance-Simulator).
- [Prior version video presentation](https://youtu.be/aheoF2fjVXM) (demonstrates the earlier standalone algorithm labs, not version 2.0).
- `algorithms.html` retains the original interface and algorithms with a link back to the new laboratory.
- The six original JavaScript subsystem files remain byte-for-byte unchanged. `LEGACY_README.md` preserves the original README.
- The Fall 2026 update introduces new implementation in `kernel.js`, a new entry point, responsive UI, explicit scenarios, experiments and regression tests.

## Tests

Node.js is optional for normal use, but required to execute the regression tests.

```sh
node tests/kernel.test.cjs
node tests/ui-smoke.test.cjs
```

The first test checks 11 assertion groups including 252 workload/policy configurations and resource invariants. The second checks UI event wiring against a lightweight DOM adapter; it does not replace real-browser testing. See [TEST_REPORT.md](TEST_REPORT.md) and [DEMO_GUIDE.md](DEMO_GUIDE.md).

## Model assumptions and limits

- Single simulated CPU, one disk, discrete deterministic ticks; no real CPU execution or host OS resource modification.
- Simulated fork uses a designated child continuation rather than executing the exact same instruction stream from the return point. It models PID/PPID, return values, inherited descriptor entries, blocking wait and exit notification. It does not copy memory contents, implement copy-on-write, shared open-file descriptions, offsets, or full zombie/orphan semantics.
- User programs use known instruction arrays; SJF estimates the next user burst from that known sequence, rather than predicting real burst lengths. Context-switch and interrupt overhead are events, not separate extra ticks.
- All referenced pages are modeled as clean, with no dirty-page write-back. A page-faulted instruction retries after page-in. TLB is flushed on a switch to another process.
- Disk duration is an illustrative 2 + ceil(seek distance / 30) ticks, not a physical performance prediction. File storage and permissions are simplified.
- Deadlock cycle detection is valid for the model's single-instance mutexes; it is not a general multi-instance deadlock detector. The original Banker’s algorithm lab is separate.
- Trace buffers retain the most recent 600 events and 1,000 timeline entries. Runs are capped at 2,500 ticks.
- Standard core OS topics are covered, but instructor-specific syllabus and grading criteria still need confirmation.


## OS-SimX 2.0 Screenshots

### System Overview

![System Overview](screenshots/v2/01-system-overview.jpg)

### Process Management and CPU

![Process Management and CPU](screenshots/v2/02-process-management.jpg)

### Virtual Memory and MMU

![Virtual Memory and MMU](screenshots/v2/03-virtual-memory.jpg)

### I/O and File System

![I/O and File System](screenshots/v2/04-io-filesystem.jpg)

### Process Synchronization

![Process Synchronization](screenshots/v2/05-synchronization.jpg)

### Deadlock Detection

![Deadlock Detection](screenshots/v2/06-deadlock.jpg)

### Experiment Laboratory

![Experiment Laboratory](screenshots/v2/07-experiment-lab.jpg)

