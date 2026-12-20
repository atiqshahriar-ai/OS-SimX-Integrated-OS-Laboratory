# Verification report — OS-SimX 2.0

## Executed tests

- JavaScript syntax checks: all six original modules plus kernel and UI.
- Core kernel regression suite: 11 test groups PASS.
- Configuration sweep: 252 combinations of seven workload scenarios, three CPU policies, three frame counts, two page replacement policies and two disk policies. All checked per-tick invariants; zero capped runs in this sweep.
- UI DOM-adapter smoke test: PASS for initialization, navigation, configuration, stepping, run/pause scheduling, process selection, comparison, scenario changes and deadlock recovery.
- Original six JavaScript files: preserved byte-for-byte from uploaded source.
- Real browser / visual review: NOT executed. The workspace Chromium launcher was present but its browser binary was missing. Device-specific responsive layout, legacy browser behavior, download and deployment require acceptance testing on the student's phone.

## Deterministic sample outputs

These are observed in the Node model, using each scenario's UI default configuration.

| Scenario | Ticks | CPU utilization | Page faults | Completion |
|---|---:|---:|---:|---|
| Multiprogrammed system | 51 | 74.5% | 12 | 4 normal exits |
| Parent and child processes | 19 | 68.4% | 2 | 2 normal exits |
| Virtual memory pressure | 56 | 64.3% | 16 | 2 normal exits |
| File I/O and protection | 12 | 91.7% | 0 | 3 normal exits, 1 denied access |
| Race condition | 8 | 100% | 0 | 2 exits, counter = 1 |
| Critical section | 12 | 100% | 0 | 2 exits, counter = 2 |
| Deadlock | 4 | 100% (before stall) | 0 | P1 → P2 → P1, no exits before recovery |

## Manual device acceptance checklist (pending)

- [ ] In modern Chrome on Android, open local index.html through the local HTTP server.
- [ ] Overview renders without clipping; section navigation can scroll horizontally on small screens.
- [ ] Run/Step/Reset and speed controls respond; settings reset with the selected policies.
- [ ] Inspect all seven main views and each workload scenario; compare using the deterministic outputs above.
- [ ] In Deadlock scenario, choose Abort P1 and run to completion; confirm P2 exits.
- [ ] Export current trace JSON, open it and check events and metrics.
- [ ] Open Original algorithm labs and verify scheduling, memory, deadlock and disk views work as previously.
- [ ] Deploy to the new GitHub Pages URL; test the live site in an incognito browser and in a desktop browser.
- [ ] Record current-version screenshots and a new presentation video if the instructor requires them.

No grade or instructor acceptance is claimed. Actual course criteria, device acceptance and deployment are pending.
