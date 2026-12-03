// Runs the emulator integration tests against the production rules files (../taskmate/firestore.rules and storage.rules).
// Start the emulators first; docs/emulators.md has the commands and the ports.
//
//   npm run test:emu              main suites: Firestore 127.0.0.1:8085, Storage 127.0.0.1:9199
//   npm run test:emu:hr-storage   employee-file Storage suite: Firestore 127.0.0.1:8086, Storage 127.0.0.1:9200
//
// Files run one at a time (--no-file-parallelism): the Java emulators need most of a small machine's memory, and
// parallel suites have run it out of commit space. A host already set in the environment wins over the default.
import { spawnSync } from 'node:child_process';

const MODES = {
  main: {
    hosts: { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085', FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9199' },
    args: ['src/data', '--exclude', 'src/data/orgsHrStorage.emu.test.ts'],
  },
  'hr-storage': {
    hosts: { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8086', FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9200', HR_STORAGE_PORT: '9200' },
    args: ['src/data/orgsHrStorage.emu.test.ts'],
  },
};

const mode = process.argv[2] ?? 'main';
const cfg = MODES[mode];
if (!cfg) {
  console.error(`Unknown mode "${mode}". Use one of: ${Object.keys(MODES).join(', ')}.`);
  process.exit(2);
}

const env = { ...process.env };
for (const [name, value] of Object.entries(cfg.hosts)) env[name] = process.env[name] || value;

const r = spawnSync('npx', ['vitest', 'run', ...cfg.args, '--no-file-parallelism'], { stdio: 'inherit', shell: true, env });
process.exit(r.status ?? 1);
