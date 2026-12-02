# Mac Studio SSH repair, 29 November 2026

The laptop’s saved Fieldpane SSH connection reaches `savorgserver`. The Studio serves Fieldpane 0.1.11 on remote loopback port 3775. The laptop assigns the local forwarding port when it connects.

## Folder scanning

The Studio home project sets `ignoreRepositories` to `["."]` in `~/cod3.json`. The folder scan used to read protected home directories anyway. On an isolated server on the Studio, this occupied every filesystem worker and prevented even a request for the environment descriptor from completing.

[WorkspaceFolders.ts](apps/server/src/workspace/WorkspaceFolders.ts) now applies exclusions before probing for repositories. Suggestions explicitly listed in a workspace file still work. [WorkspaceFolders.test.ts](apps/server/src/workspace/WorkspaceFolders.test.ts) covers both a named exclusion and the whole-project exclusion.

## Installation and verification

The Studio’s `~/.local/bin/fieldpane` uses the corrected standalone server for `serve` while the installed desktop version is 0.1.11. The release and the original launcher are under `~/.local/share/fieldpane-ssh/0.1.11-596ca4cc/` on the Studio. The source change is in this checkout on `main`.

All 27 workspace-folder and project-service tests passed. The laptop desktop rebuilt its saved SSH forward after the restart. The home-folder scan completed over that forward, and the Studio replied to a plain message typed into a separate draft. The test thread was archived. The captured traces do not identify which request first stalled the user’s session.

To repeat the source checks from `apps/server`, run `vp test run src/workspace/WorkspaceFolders.test.ts src/project/ProjectService.test.ts`. To check the deployed identity over SSH, run `ssh -T -o BatchMode=yes savorgserver 'curl -fsS --max-time 4 http://127.0.0.1:3775/.well-known/cod3/environment'`. The environment ID should be `7877200c-4211-430e-b601-e38681824b5e`.
