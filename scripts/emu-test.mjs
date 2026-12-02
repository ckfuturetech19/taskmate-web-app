// Runs the Firestore-emulator integration tests against the production rules file (../taskmate/firestore.rules).
// Prereq: a Firestore emulator on 127.0.0.1:8085, e.g.
//   java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-v1.19.8.jar --host=127.0.0.1 --port=8085 --rules=../taskmate/firestore.rules
// (this jar runs on Java 17; the one bundled with firebase-tools 15 needs Java 21)
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['vitest', 'run', 'src/data'], { stdio: 'inherit', shell: true, env: { ...process.env, FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085' } });
process.exit(r.status ?? 1);
