// Optional preview-only fixture, separate from production build.
import {readFileSync,writeFileSync} from 'node:fs';
import {protectedFragment} from '../protected-network.mjs';
const known=JSON.parse(readFileSync(new URL('../evidence/protected-testnet.json',import.meta.url),'utf8'));
const routes={judge:'/judge',create:'/protected',paid:'/protected'+protectedFragment(known.settled),refund:'/protected'+protectedFragment(known.timedOut)};
const scenario=process.argv[2]??'judge';
if(!Object.hasOwn(routes,scenario)) throw Error('Expected judge, create, paid or refund.');
const sizes=[360,390,430,768];
const frames=sizes.map(width=>`<article><h2>${scenario} · ${width} px</h2><iframe width="${width}" title="${scenario} ${width}px" src="${routes[scenario]}"></iframe></article>`).join('');
const template=readFileSync(new URL('../test/browser/viewport.template.html',import.meta.url),'utf8');
writeFileSync(new URL(`../web/_viewport-${scenario}.html`,import.meta.url),template.replace('FRAMES',frames));
