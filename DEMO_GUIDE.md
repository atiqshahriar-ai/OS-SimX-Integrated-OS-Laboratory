# OS-SimX 2.0 — Demonstration and viva guide

## Presentation objective

Explain that the core contribution in this revision is integration: the simulated operating system controls processes, CPU scheduling, virtual memory, file I/O and synchronization through a common kernel and shared process state. Do not present the earlier algorithm visualizers as the entire project.

## Suggested 5–7 minute demonstration

1. **Kernel architecture:** show the system overview. Explain user programs, kernel, PCB/ready queue, physical memory and asynchronous disk. Use Step +1; observe a process dispatch and page fault.
2. **Cross-subsystem trace:** in Virtual memory identify absent PTE, VPN and offset. Move to I/O and inspect the queued page-in. Continue until a disk completion IRQ wakes the process; return to CPU and demonstrate that the instruction retries and an address translates successfully. The process state and elapsed ticks remain consistent across tabs.
3. **Process creation:** select Parent and child processes (resets system). Step through open(), fork(), wait(), child read(), and child exit. Inspect the parent and child PCBs, PPID, inherited FD, return values and shared scheduling.
4. **Protection:** choose File I/O and protection, run to completion, inspect the log for successful open/read/write and an EACCES denial for a guest.
5. **Synchronization:** choose Race condition (RR quantum 1), run to completion, expected counter = 1. Choose Critical section, same instructions with mutex, expected counter = 2. Explain why individual instructions are not a critical section.
6. **Deadlock:** choose Deadlock and recovery; advance four ticks. Show P1 → P2 → P1 and Coffman conditions. Abort P1 explicitly, then run until P2 exits. Explain detection and recovery versus avoidance.
7. **Experiments:** choose Multiprogrammed system and run policy comparison. Explain waiting time, response, utilization, page faults and seek distance as separate metrics. Export JSON for evidence.

## Questions to prepare

**What makes this different from a scheduling algorithm visualizer?**
All views use a shared kernel state. A page fault suspends a real simulated process, the disk controller services its request asynchronously, completion produces an interrupt, and the scheduler can run that process again. Those effects are not isolated diagrams.

**Why do we need a PCB?**
A PCB holds the metadata required to manage a process, including PID, state, program counter, saved register and resource mappings. During dispatch the simulator records which PCB is restored.

**What is a system call?**
A controlled request from a user program to kernel services. In the simulation, calls such as open, read, write, fork and wait execute through the kernel; invalid access returns an error.

**Why does a page fault block a process?**
A needed virtual page is not resident. The kernel requests a disk page-in and waits for completion while other ready processes may run. After the interrupt, the process retries the reference.

**TLB miss vs page fault?**
A TLB miss can be resolved from a present page-table entry. A page fault in this model means the required page is absent from physical memory and requires page-in.

**What is the difference between preemption and blocking?**
Preemption returns a running process to Ready (e.g. timer quantum expiration). Blocking moves it to Blocked until a needed event or resource becomes available.

**What do fork and wait demonstrate?**
A parent creates a child process and receives the child's PID; the child receives zero. Wait blocks until a child terminates. This is a simplified fork model: designated child continuation, copied descriptor entries, no COW or full POSIX FD behavior.

**What are the four Coffman conditions?**
Mutual exclusion, hold and wait, no preemption, circular wait. The opposing lock acquisition workload can satisfy all four.

**How is the race prevented?**
The mutex guards the load/add/store sequence. Only one process owns the lock; the other blocks, and ownership passes on release.

**Is this an actual kernel?**
No. It is a deterministic executable educational model of OS behavior. Real OS kernels execute on hardware, handle machine-code privilege transitions and have much richer VM, VFS and scheduler semantics. We deliberately model a tractable subset and verify its invariants systematically.

## Instructor-specific verification

Compare the demo and source files against the actual CSE 323 project rubric. If the instructor requires a bootable OS, xv6 modifications, or direct Linux kernel programming, this web model alone does not satisfy that requirement. It is designed to explain systems mechanisms and integration rather than claim bare-metal implementation.
