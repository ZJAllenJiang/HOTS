"""Embed the painted head, costume and material maps into export-hunter's GLB."""
import json
from pathlib import Path
import struct
import sys
import numpy as np

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / 'public/models/grayharbor/pathfinder.glb'
# Atlas tiles are in the same order as grayharbor-textures.py.
TILES = {'Storm mantle':0, 'Raised storm collar':0, 'Knee and shaped greave':1,
         'Steel wrist guard':1, 'Caster body':1, 'Grounded boot':2, 'Leather glove':2,
         'Swept hair':3, 'Plaited hair':3, 'Compass clasp':4, 'Lamp frame':4,
         'Ear and hoop':4, 'Trouser and thigh panel':5, 'Fitted oilskin jacket':6,
         'Coat sleeve':7}


def bind(src, output):
    raw = src.read_bytes()
    end = 20 + struct.unpack_from('<I',raw,12)[0]
    doc = json.loads(raw[20:end])
    blob = bytearray(raw[end+8:])
    views, accessors = doc['bufferViews'], doc['accessors']

    def append(data):
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
        blob.extend(data)
        blob.extend(b'\0' * (-len(blob)%4))
        return len(views)-1

    def read_float(index, width):
        acc = accessors[index]
        view = views[acc['bufferView']]
        assert acc['componentType']==5126 and view.get('byteStride', width*4)==width*4
        offset = view.get('byteOffset',0)+acc.get('byteOffset',0)
        return np.frombuffer(blob, '<f4', acc['count']*width, offset).reshape(-1,width).copy()

    doc.update(images=[], textures=[])
    for i, file in enumerate(['cloth-and-metal.jpg','roughness-metalness.png','face.jpg']):
        data = (HERE / ('grayharbor-'+file)).read_bytes()
        mime = 'image/png' if file.endswith('.png') else 'image/jpeg'
        doc['images'].append(dict(bufferView=append(data),mimeType=mime,name=file))
        doc['textures'].append(dict(source=i))
    materials = doc['materials']
    face = len(materials)
    materials.append(dict(name='Salt wind',pbrMetallicRoughness=dict(
        baseColorTexture=dict(index=2),metallicFactor=0,roughnessFactor=.85)))
    processed=set()
    for node in doc['nodes']:
        if 'mesh' not in node or node['mesh'] in processed:
            continue
        processed.add(node['mesh'])
        prim, = doc['meshes'][node['mesh']]['primitives']
        mat = materials[prim['material']]
        if 'emissiveFactor' in mat:
            continue
        attr = prim['attributes']
        pos = read_float(attr['POSITION'],3)
        name = node['name'].removesuffix(' -1').removesuffix(' 1')
        if name == 'Face':
            prim['material']=face
            del attr['COLOR_0']
            uv = read_float(attr['TEXCOORD_0'],2)
            uv[:,1] = 1-uv[:,1]
            # Keep the painted features on the front half of the head.
            back = pos[:,2] < -.025
            uv[back,0] = np.where(pos[back,0]>0,.99,.01)
        else:
            tile = TILES[name]
            xy = pos[:,[0,1]].copy()
            xy[:,0] += .32*pos[:,2]
            xy[:,1] *= -1
            uv = (xy-xy.min(axis=0))/np.maximum(np.ptp(xy,axis=0),.001)
            uv = ((uv*.92+.04)+[tile%4,tile//4])/[4,2]
            mat.update(name='Harbor kit',pbrMetallicRoughness=dict(
                baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=1),
                metallicFactor=1,roughnessFactor=1))
        attr['TEXCOORD_0'] = len(accessors)
        accessors.append(dict(bufferView=append(uv.astype('<f4').tobytes()),
                              count=len(pos),componentType=5126,type='VEC2'))
    doc['buffers'][0]['byteLength']=len(blob)
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(blob),len(header),b'JSON')
                       +header+struct.pack('<I4s',len(blob),b'BIN\0')+blob)


if __name__=='__main__':
    bind(Path(sys.argv[1]),Path(sys.argv[2]) if len(sys.argv)>2 else OUTPUT)
