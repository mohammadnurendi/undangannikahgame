// Minimal static server for the existing game (test use only). Serves ../sites/rifqi-nadzhifah-game/dist.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '../sites/rifqi-nadzhifah-game/dist');
const port = Number(process.env.GAME_PORT ?? 8765);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };

createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(root + sep)) {
        res.writeHead(403).end();
        return;
    }
    try {
        const { size } = statSync(file);
        res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size });
        createReadStream(file).pipe(res);
    } catch {
        res.writeHead(404).end();
    }
}).listen(port, '127.0.0.1', () => console.log(`game on http://127.0.0.1:${port}/`));
