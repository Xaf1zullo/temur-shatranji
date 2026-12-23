// Runs the game on this computer: `npm run dev`, then open http://localhost:5173
// No Telegram needed: dev sign-in is on, and the server listens on this machine only.
import { spawn } from 'node:child_process';

const env = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  HOST: '127.0.0.1',
  PORT: '3001',
};

// Children get no stdin: two watchers reading the same console input can hang on Windows
const children = ['server', 'web'].map((name) =>
  spawn(`npm --workspace=${name} run dev`, { env, stdio: ['ignore', 'inherit', 'inherit'], shell: true }),
);

const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on('exit', stop));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
