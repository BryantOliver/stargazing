// Opens Nightwatch. If a copy is already running, opens that one instead of failing on the busy port.
import { spawn } from 'node:child_process';

const url = 'http://localhost:4173/';

const running = await fetch(url, { signal: AbortSignal.timeout(1500) })
  .then((r) => r.text())
  .then((html) => html.includes('<title>Nightwatch</title>'), () => false);

if (running) {
  console.log(`Nightwatch is already running at ${url}`);
  const [command, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).unref();
} else {
  const { build, preview } = await import('vite');
  await build({ logLevel: 'warn' });
  const server = await preview({ preview: { port: 4173, strictPort: true, open: true } });
  server.printUrls();
  console.log('Keep this window open while you use Nightwatch. Close it to stop.');
}
