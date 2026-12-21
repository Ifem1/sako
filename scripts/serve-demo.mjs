import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../web/', import.meta.url)).replace(/[\\/]$/, '');
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const routing = new Map(config.rewrites.map(({source,destination}) => [source,destination]));
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon' };
const headers = Object.fromEntries(config.headers.flatMap(row => row.headers).map(({key,value}) => [key,value]));

export function resolveDemoFile(input) {
  if(typeof input!=='string'||!input.startsWith('/')||input.startsWith('//')) return null;
  const path = (input.split('?')[0]||'/').replace(/\/$/,'')||'/';
  // Sako never needs percent-encoded filenames or nested directories. Do not
  // reinterpret encoded traversal or proxy an absolute URL.
  if(!/^\/[a-zA-Z0-9_.-]*$/.test(path)||path.includes('..')) return null;
  const target = routing.get(path) ?? (path==='/'?'/index.html':path);
  const contentType = mime[extname(target)];
  if(!contentType) return null;
  const file=resolve(root,'.'+target);
  return file.startsWith(root+sep)? {file,contentType}:null;
}

export function createDemoServer() {
  return createServer(async (req,res)=>{
    if(req.method!=='GET'&&req.method!=='HEAD') {res.writeHead(405,{...headers,Allow:'GET, HEAD'});res.end();return;}
    const target=resolveDemoFile(req.url);
    try {
      if(!target)throw Error('Not found');
      const data=await readFile(target.file);
      res.writeHead(200,{...headers,'Content-Type':target.contentType,'Content-Length':data.length});
      res.end(req.method==='HEAD'?undefined:data);
    } catch {
      res.writeHead(404,{...headers,'Content-Type':'text/plain; charset=utf-8'});
      res.end(req.method==='HEAD'?undefined:'Sako demo route not found.');
    }
  });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const port=Number(process.env.PORT??4173);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be a valid local port.');
  createDemoServer().listen(port,'127.0.0.1',()=>console.log('Sako Testnet demo: http://127.0.0.1:'+port+'/judge'));
}
