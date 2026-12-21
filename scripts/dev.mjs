import { context } from 'esbuild';
import { spawn } from 'node:child_process';
import path from 'node:path';

const outfile = path.resolve('dist/server.cjs');
let serverProc = null;
let shuttingDown = false;

function stopServer() {
  return new Promise((resolve) => {
    if (!serverProc || serverProc.killed || serverProc.exitCode !== null) {
      serverProc = null;
      return resolve();
    }
    const proc = serverProc;
    serverProc = null;
    proc.once('exit', () => resolve());
    proc.kill('SIGTERM');
    setTimeout(() => {
      try {
        if (proc.exitCode === null) proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 2000).unref();
  });
}

async function startOrRestartServer() {
  if (shuttingDown) return;
  await stopServer();
  if (shuttingDown) return;
  serverProc = spawn(process.execPath, [outfile], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'development' },
  });
  serverProc.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      console.error(`\n[dev] Server exited with code ${code}. Waiting for file changes...`);
    }
  });
}

const restartPlugin = {
  name: 'restart-server',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) {
        console.error('[dev] Build failed; keeping previous server state.');
        return;
      }
      await startOrRestartServer();
    });
  },
};

async function main() {
  const ctx = await context({
    entryPoints: ['server.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    sourcemap: true,
    outfile,
    plugins: [restartPlugin],
  });

  await ctx.watch();
  console.log('[dev] Watching server files with esbuild (bypassing incompatible tsx binary)...');

  const cleanup = async () => {
    shuttingDown = true;
    await ctx.dispose();
    await stopServer();
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('[dev] Fatal error:', err);
  process.exit(1);
});
