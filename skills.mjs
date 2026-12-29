import {readFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {crc32,deflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';

// A release is an explicit list of files. Private tools and the project-only
// flash-isle-dev skill are never discovered by walking the working directory.
const entries = [
  ['meshy-land-art','V3 游戏美术','美术特效','Blender · URP','用六张实机对照图，检查材质、仓库布光和空间层次。','对照 V3 样板检查这个场景的材质、灯光和网页实机表现，先列出最影响观感的三处问题。','art'],
  ['game-audio','游戏音效','音效手感','Python · Web Audio','按动作和材质挑选音效，轻量版内含 512 个 CC0 短音效。','为金币拾取、落地和按键各找三个短音效候选，保留出处，先不改游戏。','wave'],
  ['game-vfx-flipbook','粒子与序列帧','美术特效','Three.js · Node.js','制作序列帧图集，让火花、烟雾与命中动作同步。','检查项目的渲染器，为命中效果规划一张 4 × 4 序列帧图集，给出移动端降级方案。','burst'],
  ['fps-shooter','第一人称射击','射击动作','Unity · FPS','核对开镜、射速与命中判定，排查贴墙误射和切屏补射。','检查这把武器在不同帧率下的射速与弹量结算，重点复现贴墙射击。','aim'],
  ['stylized-foliage','风格化植被','美术特效','WebGPU · Three.js','从一簇草到整片花海，处理风场、远景简化与实例化绘制。','为这个 WebGL 场景设计随风摆动的草丛，保留原渲染器，检查低视角穿插。','leaf'],
  ['game-feel','射击反馈','音效手感','Unity · FPS','调校后坐、镜头回正与命中提示，让每次开火都清晰可控。','把当前武器的后坐、枪口反馈和命中提示拆开测试，优先减少镜头不适。','pulse'],
  ['unity-animation','手臂与换弹','射击动作','Unity · Animator','对齐手臂骨骼、弹匣挂点和换弹事件，检查中断后的状态。','检查换弹动画、弹匣挂点与弹量变化的同步，覆盖中途打断。','motion'],
  ['voxel-destruction-budget','体素破坏','射击动作','通用 · Voxel','按命中距离和材料硬度分配伤害，让裂纹、碎块和掉落对应。','为木头和石块设计体素伤害预算，验证零伤害、局部裂纹和恰好击碎。','cube'],
  ['unity-physics','物理与碰撞','Unity 工程','Unity · Physics','定位掩体穿透、射线误判和碰撞层冲突，复查墙角与斜坡。','排查贴墙时射线穿过掩体的问题，分别检查碰撞层、起点和触发器。','physics'],
  ['unity-input-system','键鼠与触控','Unity 工程','Unity · Input System','检查按键冲突、指针锁定与窗口失焦，验证浏览器内操作。','排查空格触发射击的问题，检查键位映射、网页焦点和失焦后的按键状态。','keys'],
  ['unity-build-size','首包体积优化','Unity 工程','Unity · Python','定位占用最大的纹理和音频，区分构建体积与实际下载量。','从现有构建报告找出最大的三类资源，给出可验证的首包优化顺序。','size'],
  ['unity-build-pipeline','网页构建与验收','Unity 工程','Unity · WebGL','跟踪构建日志、压缩和加载路径，定位网页黑屏和启动失败。','按网页构建流程排查黑屏，从第一条异常开始，区分资源问题和渲染问题。','build'],
  ['unity-scriptableobjects','游戏配置管理','Unity 工程','Unity · C#','分离武器配置和对局状态，防止运行时数据污染下一局。','检查武器配置中哪些字段应作为共享配置，哪些必须保留为每局独立状态。','settings']
];

const mesh = ['game-audio','game-vfx-flipbook','stylized-foliage','voxel-destruction-budget'];
function attribution(id) {
  if (id==='meshy-land-art') return {author:'闪游岛原创',license:'使用说明',source:'https://github.com/jaguarliuu/flash-isle/tree/main/.agents/skills/meshy-land-art'};
  if (mesh.includes(id)) return {author:'Meshy · 闪游岛适配',license:id==='game-audio'?'MIT + CC0':'MIT',source:'https://meshy.land/zh/skills/'+id};
  return {author:'awesome-gamedev-agent-skills · 闪游岛适配',license:'Apache-2.0',source:'https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be'};
}

// Small, deterministic ZIP32 archives. Store already compressed assets as-is.
function archive(files) {
  const locals=[], directory=[];
  let offset=0;
  for (const [key,raw] of files) {
    const name=Buffer.from(key);
    const method=/\.(png|zip|gz)$/.test(key)?0:8;
    const data=method?deflateRawSync(raw):raw;
    const local=Buffer.alloc(30), central=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(0x800,6);
    local.writeUInt16LE(method,8);
    local.writeUInt16LE(0x21,12);
    local.writeUInt32LE(crc32(raw),14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(raw.length,22);
    local.writeUInt16LE(name.length,26);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20,4);
    local.copy(central,6,4);
    central.writeUInt32LE(offset,42);
    locals.push(local,name,data);
    directory.push(central,name);
    offset+=local.length+name.length+data.length;
  }
  const records=Buffer.concat(directory), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.size,8);
  end.writeUInt16LE(files.size,10);
  end.writeUInt32LE(records.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,records,end]);
}

export function publishSkills(root,output) {
  const approved=JSON.parse(readFileSync(join(root,'skill-files.json'),'utf8'));
  const all=new Map();
  function pack(id,files) {
    const bytes=archive(files);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    const url='skills/'+id+'-'+sha256.slice(0,12)+'.zip';
    output.set(url,bytes);
    return {url,bytes:bytes.length,sha256,files:files.size};
  }
  const items=entries.map(([id,title,group,tools,summary,example,icon])=>{
    const files=new Map();
    const paths=approved[id];
    for(const key of ['SKILL.md','agents/openai.yaml','NOTICE',...(id==='meshy-land-art'?[]:['LICENSE'])])
      if(!paths?.includes(key)) throw Error('缺少技能声明 '+id+'/'+key);
    for(const file of paths) {
      const key=id+'/'+file;
      if (all.has(key)) throw Error('重复技能文件 '+key);
      let path=root;
      for(const part of ['.agents','skills',...key.split('/')]) {
        if(part!=='.agents' && !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part)) throw Error('路径无效 '+key);
        path=join(path,part);
        if (lstatSync(path).isSymbolicLink()) throw Error('不允许符号链接 '+key);
      }
      const body=readFileSync(path);
      if (!body.length || (file==='SKILL.md' && !body.toString().split(/\r?\n/).includes('name: '+id))) throw Error('请核对技能 '+key);
      files.set(key,body);
      all.set(key,body);
    }
    return {id,title,group,tools,summary,example,icon,...attribution(id),...pack(id,files)};
  });
  if (Object.keys(approved).length!==items.length) throw Error('技能清单与条目不一致');
  const catalog={items,bundle:pack('flash-isle-skills',all)};
  output.set('skills/catalog.json',Buffer.from(JSON.stringify(catalog,null,2)+'\n'));
  return catalog;
}
