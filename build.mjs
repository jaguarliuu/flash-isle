// Build without executing any game code or installing dependencies.
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {publishSkills} from './skills.mjs';
import {lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const validID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const root = dirname(fileURLToPath(import.meta.url));
const shell = ['index.html','app.js','style.css','icons.svg','mark.svg','avatar.svg','cover.svg','warehouse.svg','showcase.css','showcase.js'];
const decoder = new TextDecoder('utf-8',{fatal:true});
const decode = bytes => decoder.decode(bytes);
const defaults = {version:'1.0',genre:'其他',description:'单人游戏，打开即可游玩。'};
const check = (ok,message) => { if (!ok) throw Error(message); };

function read(path,limit=96*1024*1024) {
  const st=lstatSync(path);
  check(st.isFile() && st.size>0 && st.size<=limit,'需要非空、大小合规的普通文件 '+path);
  return readFileSync(path);
}
// Keep the source playable offline. On the site a large MP4 can use native
// range requests without blocking the game shell behind a base64 download.
function separateVideo(page,fail) {
  const prefix='data:video/mp4;base64,';
  const start=page.indexOf(prefix);
  const quote=page[start-1];
  if (start<1 || (quote!=='"' && quote!=="'") || page.lastIndexOf(prefix)!==start)
    fail('streamVideo 需要一个用引号包住的内嵌 MP4');
  const end=page.indexOf(quote,start+prefix.length);
  if (end<0) fail('内嵌 MP4 缺少结束引号');
  const base64=page.slice(start+prefix.length,end);
  const body=Buffer.from(base64,'base64');
  if (body.toString('base64')!==base64 || body.toString('latin1',4,8)!=='ftyp')
    fail('内嵌 MP4 的内容无效');
  const file='playback-'+sha(body).slice(0,16)+'.mp4';
  return {file,body,html:Buffer.from(page.slice(0,start)+file+page.slice(end))};
}

export function collect(folder) {
  const files = new Map();
  const ids = new Set();
  const items = [];
  check(lstatSync(folder).isDirectory(),'游戏目录无效');
  const names = new Set(readdirSync(folder).sort());
  for (const name of names) {
    if (name.startsWith('.') || !/\.html$/i.test(name)) continue;
    const stem=name.slice(0,-5);
    const fail=why => {throw Error(name+' · '+why);};
    if (!stem.trim() || /[\\/\x00-\x1f]/.test(stem)) fail('文件名无效');
    const sibling=stem+'.json';
    const meta=names.has(sibling) ? JSON.parse(decode(read(join(folder,sibling),65536))) : {};
    if (!meta || typeof meta!=='object' || Array.isArray(meta)) fail('游戏资料需要 JSON 对象');
    for (const k of ['hidden','featured','streamVideo']) {
      if (k in meta && typeof meta[k]!=='boolean') fail(k+' 必须是布尔值');
    }
    if (meta.hidden) continue;
    const norm=stem.normalize('NFC').toLowerCase();
    const id=meta.id ?? (validID.test(norm) ? norm : 'game-'+sha(norm).slice(0,12));
    if (typeof id!=='string' || !validID.test(id) || id==='warehouse-07' || ids.has(id)) fail('编号无效或重复');
    ids.add(id);
    const html=read(join(folder,name));
    const page=decode(html);
    if (!/<(?:!doctype\s+html|html|head|body|canvas|script|div|main)\b/i.test(page)) fail('需要一个可运行的 HTML 文件');
    const fromTitle=page.slice(0,32768).match(/<title\b[^>]*>([^<]+)<\/title\s*>/i)?.[1].trim();
    const {title,genre,description,version,tags,controls=[],featured=false,order=1000} =
      {...defaults,title:fromTitle || stem,...meta};
    for (const [k,v,max] of [['title',title,50],['genre',genre,12],['description',description,160]]) {
      if (typeof v!=='string' || !v.trim() || v.length>max) fail(k+' 不能为空或超长');
    }
    if (typeof version!=='string' || !/^[a-z0-9][a-z0-9._-]{0,23}$/i.test(version)) fail('版本号格式有误');
    if (!Number.isSafeInteger(order)) fail('order 需要是整数');
    const labels=tags ?? [genre,'单机'];
    if (!Array.isArray(labels) || labels.length>4 || labels.some(t=>typeof t!=='string' || t.length>22)) fail('标签格式有误');
    if (!Array.isArray(controls) || controls.some(r=>!Array.isArray(r)||r.length!==2||r.some(v=>typeof v!=='string'))) fail('操作说明格式有误');
    const video=meta.streamVideo ? separateVideo(page,fail) : null;
    const content=video?.html ?? html;
    const folderKey='games/'+id+'/'+sha(content).slice(0,16)+'/';
    const entry=folderKey+'index.html';
    files.set(entry,content);
    if (video) files.set(folderKey+video.file,video.body);
    const row={id,title,genre,description,version,featured,tags:labels,controls,entry,bytes:content.length};
    const media={cover:['.webp','.png','.jpg'],thumb:['.sm.webp'],banner:['.wide.webp'],bannerSm:['.wide-sm.webp'],preview:['.mp4']};
    for (const [field,suffixes] of Object.entries(media)) {
      const src=suffixes.map(ext=>stem+ext).find(file=>names.has(file));
      if (!src) continue;
      const body=read(join(folder,src));
      const url='art/'+id+'-'+field+'-'+sha(body).slice(0,16)+extname(src);
      files.set(url,body);
      row[field]=url;
    }
    items.push({order,row});
  }
  const games=items.sort((a,b)=>a.order-b.order).map(i=>i.row);
  return {files,games};
}

// The flagship uses a fixed, audited WebGL release. Ignore unrelated local files.
function warehouse(files) {
  const dir=join(root,'warehouse');
  const input=key=>read(join(dir,key));
  const {manifest,id,title,genre,tags,description,version,controls}=JSON.parse(decode(input('game.json')));
  check(id==='warehouse-07','主推游戏编号无效');
  const game=new Map();
  for (const file of ['index.html','depot.webp','audio.js','clips.js','range.css','range.js',
                       'Build/Stride07.loader.js','Build/Stride07.framework.js']) game.set(file,input(file));
  for (const k of ['data','wasm']) {
    const {length,sha256,chunks}=manifest[k];
    const parts=chunks.map(({key,size},i)=>{
      check(key==='Build/'+k+'-'+String(i).padStart(2,'0')+'.bin','分段名称无效');
      const bytes=input(key);
      check(bytes.length===size,'分段不完整 '+key);
      game.set(key,bytes);
      return bytes;
    });
    const raw=gunzipSync(Buffer.concat(parts));
    check(raw.length===length && sha(raw)===sha256,'Unity 文件校验失败 '+k);
  }
  game.set('build.json',Buffer.from(JSON.stringify(manifest)));
  const prefix='games/'+id+'/'+sha([...game].map(([file,body])=>file+sha(body)).join('|')).slice(0,16)+'/';
  for (const [file,body] of game) files.set(prefix+file,body);
  function asset(key) {
    const bytes=input(key);
    const url='art/07-'+key.replace('films/','').split('.')[0]+'-'+sha(bytes).slice(0,16)+extname(key);
    files.set(url,bytes);
    return url;
  }
  const scenes=[['dock','夜航行动'],['fight','仓库防卫'],['rifle','枪械检视'],['course','越障训练']]
    .map(([key,name])=>({name,image:asset('films/'+key+'.webp'),video:asset('films/'+key+'.mp4')}));
  return {id,title,genre,tags,description,version,controls,featured:true,entry:prefix+'index.html',
    bytes:[...game.values()].reduce((sum,v)=>sum+v.length,0),cover:asset('cover.webp'),
    thumb:asset('cover-sm.webp'),banner:asset('harbor.webp'),preview:asset('trailer.mp4'),scenes};
}

function build() {
  const {files,games}=collect(join(root,'games'));
  games.unshift(warehouse(files));
  const output=new Map([...files].map(([file,bytes])=>['library/'+file,bytes]));
  check(lstatSync(join(root,'site')).isDirectory(),'网站目录无效');
  for (const file of shell) output.set(file,read(join(root,'site',file)));
  for (const file of ['skills.html','skills.css','skills.js','kits.svg']) output.set(file,read(join(root,'site',file)));
  publishSkills(root, output);
  output.set('library/catalog.json',Buffer.from(JSON.stringify({schema:1,games},null,2)+'\n'));
  const size=[...output.values()].reduce((n,b)=>n+b.length,0);
  check(size<1e9,'站点超过 GitHub Pages 的 1 GB 上限');
  const dir=join(root,'dist');
  if (existsSync(dir)) {
    check(lstatSync(dir).isDirectory() && existsSync(join(dir,'library/catalog.json')),'请改用空的构建目录');
    rmSync(dir,{recursive:true});
  }
  for (const [key,body] of output) {
    const dest=join(dir,key);
    mkdirSync(dirname(dest),{recursive:true});
    writeFileSync(dest,body);
  }
  console.log(games.length+' 款游戏、'+output.size+' 个文件、'+size+' 字节');
  for (const g of games) console.log(g.id,g.title);
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) build();
