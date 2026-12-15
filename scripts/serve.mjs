import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`端口无效：${process.argv[2]}，请使用 0–65535 的整数，例如 node scripts/serve.mjs 4180`);
  process.exit(1);
}
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
};

const server = createServer(async (request, response) => {
  const path = (request.url ?? '/').split('?')[0];
  const file = path === '/' ? '/index.html' : path;
  if (!['/index.html', '/style.css'].includes(file) && !/^\/src\/[a-z-]+\.js$/.test(file)) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const content = await readFile(new URL(file.slice(1), root));
    response.writeHead(200, { 'Content-Type': types[file.split('.').at(-1)] }).end(content);
  } catch {
    response.writeHead(404).end('Not found');
  }
});

server.on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`苔湾寻路已启动 http://127.0.0.1:${server.address().port}`);
});
