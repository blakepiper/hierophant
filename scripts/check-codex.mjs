// Probe the transport with disposable state. No account, thread or model requests.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const home = await mkdtemp(join(tmpdir(), 'hierophant-'));
const server = spawn('codex', ['app-server', '--listen', 'stdio://'], {
  cwd: home,
  env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: home },
  stdio: ['pipe', 'pipe', 'ignore'],
});
const closed = new Promise((resolve) => server.once('close', resolve));
const lines = createInterface({ input: server.stdout });
const send = (data) => server.stdin.write(JSON.stringify(data) + '\n');
const timeout = setTimeout(() => server.kill('SIGKILL'), 10000);
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.stdin.once('error', reject);
    server.once('close', () => reject(new Error('No initialize response within probe lifetime')));
    lines.on('line', (line) => {
      try {
        const reply = JSON.parse(line);
        if (reply.id !== 1) return;
        if (!reply.result?.userAgent) return reject(new Error('Unexpected initialize response'));
        send({ method: 'initialized' });
        resolve();
      } catch (error) {
        reject(error);
      }
    });
    send({
      id: 1,
      method: 'initialize',
      params: {
        clientInfo: { name: 'hierophant', title: 'Hierophant', version: '0.0.0' },
      },
    });
  });
  console.log('Codex App Server answered initialize over stdio.');
} finally {
  server.stdin.end();
  await closed;
  clearTimeout(timeout);
  await rm(home, { recursive: true, force: true });
}
