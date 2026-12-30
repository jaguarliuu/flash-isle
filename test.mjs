import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {collect} from './build.mjs';
import {publishSkills} from './skills.mjs';
import {fileURLToPath} from 'node:url';
import {inflateRawSync, crc32} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

test('技能单包与整包的文件都和公开清单一致，不包含项目专用技能',()=>{
  const root=fileURLToPath(new URL('.',import.meta.url));
  const allowed=JSON.parse(readFileSync(join(root,'skill-files.json'),'utf8'));
  const output=new Map();
  const {items,bundle}=publishSkills(root,output);
  assert.ok(items.length>0);
  assert.ok(!items.some(x=>x.id==='flash-isle-dev'));
  for(const item of [...items,bundle]){
    const zip=output.get(item.url);
    assert.equal(createHash('sha256').update(zip).digest('hex'),item.sha256);
    const expected=new Set((item.id?[item.id]:Object.keys(allowed)).flatMap(id=>allowed[id].map(file=>id+'/'+file)));
    const end=zip.length-22;
    assert.equal(zip.readUInt32LE(end),0x06054b50);
    assert.equal(zip.readUInt16LE(end+10),expected.size);
    let cursor=zip.readUInt32LE(end+16);
    for(let i=0;i<item.files;i++){
      assert.equal(zip.readUInt32LE(cursor),0x02014b50);
      const n=zip.readUInt16LE(cursor+28);
      const name=zip.toString('utf8',cursor+46,cursor+46+n);
      assert.ok(expected.delete(name),name);
      const offset=zip.readUInt32LE(cursor+42);
      assert.equal(zip.toString('utf8',offset+30,offset+30+n),name);
      const start=offset+30+n;
      const bytes=zip.subarray(start,start+zip.readUInt32LE(cursor+20));
      const raw=zip.readUInt16LE(cursor+10)===8?inflateRawSync(bytes):bytes;
      assert.equal(crc32(raw),zip.readUInt32LE(cursor+16));
      assert.ok(raw.equals(readFileSync(join(root,'.agents/skills',name))),name);
      cursor+=46+n;
    }
    assert.equal(cursor,end);
    assert.equal(expected.size,0);
  }
});

test('单个 HTML 可上架，支持中文与改版，隐藏游戏不会输出到站点', t=>{
  const folder=mkdtempSync(join(tmpdir(),'isle-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const put=(key,data)=>writeFileSync(join(folder,key),data);
  put('a.html','<html><title>A</title></html>');
  const html='<!doctype html><title>星辰</title><canvas></canvas>';
  put('新游戏.html',html);
  put('私人笔记.txt','不应发布');
  put('.draft.html',html);
  const v1=collect(folder);
  assert.equal(v1.games.length,2);
  assert.equal(v1.files.size,2);
  const first=v1.games[1];
  assert.equal(first.title,'星辰');
  assert.equal(v1.files.get(first.entry).toString(),html);
  put('新游戏.html',html+' ');
  put('新游戏.json','{"genre":"冒险","title":"星辰 2"}');
  const next=collect(folder).games[1];
  assert.equal(next.title,'星辰 2');
  assert.equal(first.id,next.id);
  assert.notEqual(first.entry,next.entry);
  put('新游戏.json','{"hidden":true}');
  assert.equal(collect(folder).files.size,1);
  put('新游戏.json','{"id":"a"}');
  assert.throws(()=>collect(folder),/重复/);
  put('新游戏.json','{"id":"../escape"}');
  assert.throws(()=>collect(folder),/无效/);
  put('新游戏.json','{');
  assert.throws(()=>collect(folder),SyntaxError);
});

test('按需拆分内嵌 MP4，入口和视频一起更新，原始 HTML 保持完整', t=>{
  const folder=mkdtempSync(join(tmpdir(),'isle-video-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const video=Buffer.from('\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2','latin1');
  const source=b=>'<html><script>const movie="data:video/mp4;base64,'+b.toString('base64')+'";</script></html>';
  const page=join(folder,'film.html'), meta=join(folder,'film.json');
  writeFileSync(page,source(video));
  const before=collect(folder);
  assert.equal(before.files.size,1);
  assert.equal(before.files.get(before.games[0].entry).toString(),source(video));
  writeFileSync(meta,'{"streamVideo":true}');
  const first=collect(folder);
  const entry=first.games[0].entry;
  const html=first.files.get(entry).toString();
  const clip=html.match(/const movie="(playback-[a-f0-9]{16}\.mp4)"/)?.[1];
  assert.ok(clip);
  assert.equal(first.files.size,2);
  assert.deepEqual(first.files.get(entry.replace('index.html',clip)),video);
  assert.equal(first.games[0].bytes,Buffer.byteLength(html));
  assert.equal(readFileSync(page,'utf8'),source(video));
  writeFileSync(page,source(Buffer.concat([video,Buffer.from('updated')])));
  assert.notEqual(collect(folder).games[0].entry,entry);
  for (const bad of [source(Buffer.from('bad')),source(video)+source(video),'<html></html>',source(video).replace('base64,','base64,!')]) {
    writeFileSync(page,bad);
    assert.throws(()=>collect(folder),/MP4/);
  }
  writeFileSync(meta,'{"streamVideo":"true"}');
  assert.throws(()=>collect(folder),/布尔值/);
});
