# Emulators and tests

Everything here runs locally against the Firebase emulators. No test uses a real account, a production project, or a production database. Passwords for the local test accounts are never written to this repository.

Commands below are for PowerShell, run from the stated folder.

## Ports

| Emulator | Port | Used by |
| --- | --- | --- |
| Auth | 9099 | The browser app in auth-emulator mode, and the test accounts |
| Firestore (main) | 8085 | The browser app in emulator mode (project `demo-taskmate-web`) and `npm run test:emu` |
| Storage (main) | 9199 | The same, for task files and employee documents |
| Firestore (HR) | 8086 | `npm run test:emu:hr-storage` only |
| Storage (HR) | 9200 | `npm run test:emu:hr-storage` only |
| Emulator hub (HR) | 4420 | Lets the HR Storage rules read the HR Firestore emulator |

The root `taskmate/firebase.json` sets Firestore to port 8080, so the 8085, 8086 and 9200 emulators need their own config files (below).

## Starting the emulators

Run these from the `taskmate` folder (the Flutter project that holds `firestore.rules` and `storage.rules`).

### Auth (9099)

```powershell
npx firebase-tools emulators:start --only auth --project demo-taskmate-web
```

This uses the auth port in `firebase.json`.

### Main Firestore (8085) and Storage (9199)

The Firebase CLI only accepts rules files inside the project folder, so write this file as `taskmate/firebase.emu-main.json`, start, and delete the file once the emulators are up:

```json
{
  "firestore": { "rules": "firestore.rules" },
  "storage": { "rules": "storage.rules" },
  "emulators": {
    "firestore": { "host": "127.0.0.1", "port": 8085 },
    "storage": { "host": "127.0.0.1", "port": 9199 },
    "ui": { "enabled": false },
    "singleProjectMode": true
  }
}
```

```powershell
npx firebase-tools emulators:start --only firestore,storage --project demo-taskmate-web --config firebase.emu-main.json
```

### HR Firestore (8086) and Storage (9200)

Write `taskmate/firebase.emu-hr.json` the same way. The two HR emulators must start from this one config, because the Storage rules read Firestore through the hub.

```json
{
  "firestore": { "rules": "firestore.rules" },
  "storage": { "rules": "storage.rules" },
  "emulators": {
    "firestore": { "host": "127.0.0.1", "port": 8086 },
    "storage": { "host": "127.0.0.1", "port": 9200 },
    "hub": { "host": "127.0.0.1", "port": 4420 },
    "ui": { "enabled": false },
    "singleProjectMode": true
  }
}
```

```powershell
npx firebase-tools emulators:start --only firestore,storage --project demo-org-hr-files --config firebase.emu-hr.json
```

### Java memory

The Firestore and Storage emulators run on Java. On a machine with little memory, cap the JVM before starting them, or Windows reports "The paging file is too small" and the emulator exits:

```powershell
$env:JAVA_TOOL_OPTIONS = "-Xms32m -Xmx512m -XX:ReservedCodeCacheSize=64m -XX:+UseSerialGC"
```

## Running the tests

Start the emulators first, then run from `taskmate-web-app`:

```powershell
npm test
npm run test:emu
npm run test:emu:hr-storage
```

- `npm test` runs the unit tests under `src/lib` (no emulator needed).
- `npm run test:emu` runs every emulator suite under `src/data` except the HR Storage suite, against Firestore 8085 and Storage 9199. The rules come from `taskmate/firestore.rules` and `taskmate/storage.rules`, which each suite loads itself.
- `npm run test:emu:hr-storage` runs the employee-file Storage suite against 8086 and 9200.

The emulator suites run one file at a time (`--no-file-parallelism`). Running them in parallel exhausted Windows' commit limit (the paging file) on the development machine.

A host set in the environment (for example `FIRESTORE_EMULATOR_HOST`) overrides the default in `scripts/emu-test.mjs`.

## Things to know

- **The Firestore emulator keeps data in memory.** Restarting it wipes everything, including the browser test organization. Re-seed after a restart.
- **Each suite clears its own project.** Suites use `demo-org-*` project ids and call `clearFirestore()`, which does not touch `demo-taskmate-web`.
- **`clearStorage()` does not clear the bucket objects of `demo-taskmate-web`.** Suites that use task files delete their own files first (see `clearTaskFiles()` in `orgsStorage.emu.test.ts`), or a leftover file makes a later upload look like an overwrite.
- **Denials show up as several error texts.** The rules report a refused read as a permission error, or as an evaluation error ("is undefined", "Null value") when the rule reads a missing document. The tests accept all of these as a denial; that pattern is intentionally broad.
- **Missing-document reads error in some rules.** Allocations and leave read `resource.data` on a document that does not exist, so a `getDoc` of a deleted record is refused rather than returning "does not exist". Tests check those cases with a query.
- **Test accounts are local.** Create them in the local Auth emulator only. Never sign in to the browser app with a real account for these tests.

## Troubleshooting

- *"Cloud Firestore rules file ... is outside of project directory"*: the config must sit in the `taskmate` folder, and the rules paths in it must be relative.
- *Emulator exits with "insufficient memory" or "paging file is too small"*: set `JAVA_TOOL_OPTIONS` as above and close other Java processes.
- *Suites fail with "already exists" or "overwrite"*: a previous run left Storage objects behind. Restart the emulators (both keep their data in memory) and run the suite again.
- *Browser shows no organization data after a restart*: expected (the Firestore emulator is in memory). Re-create the test organization.
