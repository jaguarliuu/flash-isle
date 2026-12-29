"""Read-only preflight for Meshy Land's URP/Lit packed PNG workflow."""
import argparse
import re
import struct
from pathlib import Path

def field(text, name):
    m = re.search(r'(?m)^[ \t]*(?:- )?' + re.escape(name) + r':[ \t]*(.*)$', text)
    return m.group(1).strip() if m else None

def read(path):
    return path.read_text(encoding='utf-8-sig')

def check(path):
    project = next((p.parent for p in path.parents if p.name == 'Assets'), None)
    if not project:
        raise ValueError('Specify a Unity material under Assets')
    text = read(path)
    issues = []
    if '933532a4fcc9baf4fa0491de14d08ed7' not in (field(text,'m_Shader') or ''):
        issues.append('Expected URP/Lit shader (V3 GUID)')
    if field(read(project/'ProjectSettings/ProjectSettings.asset'),'m_ActiveColorSpace') != '1':
        issues.append('Expected Linear color space')
    active = text.partition('m_ValidKeywords:')[2].partition('m_InvalidKeywords:')[0]
    for key in ['_NORMALMAP','_METALLICSPECGLOSSMAP','_OCCLUSIONMAP']:
        if key not in active:
            issues.append('Inactive keyword ' + key)
    if field(text,'_SmoothnessTextureChannel') != '0':
        issues.append('Smoothness must come from metallic alpha')
    maps = {}
    for slot in ['_BaseMap','_BumpMap','_MetallicGlossMap','_OcclusionMap']:
        match = re.search(r'(?m)^\s*-\s+' + slot + r':\s+m_Texture:\s*\{[^}\n]*guid:\s*([a-f0-9]{32})',text)
        if not match:
            issues.append('Missing '+slot)
        else:
            maps[slot] = match.group(1)
    if maps.get('_MetallicGlossMap') != maps.get('_OcclusionMap'):
        issues.append('Occlusion and metallic must share the packed mask')
    if len(set(maps.values())) != 3:
        issues.append('Expected three distinct texture assets')
    metas = {}
    for meta in (project/'Assets').rglob('*.png.meta'):
        uid = field(read(meta),'guid')
        if uid in maps.values():
            metas[uid] = meta
    for slot, uid in maps.items():
        if uid not in metas:
            issues.append('PNG unresolved: '+slot)
            continue
        meta = metas[uid]
        tex = meta.with_suffix('')
        settings = read(meta)
        with tex.open('rb') as f:
            header = f.read(26)
        if len(header)!=26 or header[:8]!=b'\x89PNG\r\n\x1a\n':
            issues.append('Invalid PNG: '+tex.name)
            continue
        w,h = struct.unpack('>II',header[16:24])
        print(slot,tex.name,w,h)
        if field(settings,'sRGBTexture') != ('1' if slot=='_BaseMap' else '0'):
            issues.append('Wrong sRGB flag: '+slot)
        if field(settings,'textureType') != ('1' if slot=='_BumpMap' else '0'):
            issues.append('Wrong texture type: '+slot)
        if slot=='_MetallicGlossMap' and (header[25]!=6 or field(settings,'alphaUsage')=='0'):
            issues.append('Packed mask requires imported RGBA')
    return issues

if __name__ == '__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('material',type=Path)
    args=ap.parse_args()
    try:
        errors=check(args.material.resolve())
    except (OSError,ValueError) as exc:
        ap.error(str(exc))
    for error in errors:
        print('FAIL:',error)
    if errors:
        raise SystemExit(1)
    print('PASS: static checks only. Inspect the rendered result separately.')
