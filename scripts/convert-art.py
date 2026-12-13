"""Convert the selected static COLLADA scenes to indexed glTF 2 binary.

Usage: python scripts/convert-art.py /tmp/empires-art-build.json
Requires NumPy. Preserves normals and both UV channels, applies scene transforms,
normalizes horizontal extent to 1, and records texture bindings in glTF extras.
Skin controllers (for gates) are exported in their bind pose; animation is not retained.
"""
import json
import math
from pathlib import Path
import struct
import sys
import xml.etree.ElementTree as ET
import numpy as np
from posed_collada import read_scene as read_posed_scene

def floats(text): return np.fromstring(text or '', sep=' ', dtype=np.float64)

def read_scene(path):
    root=ET.parse(path).getroot()
    for el in root.iter(): el.tag=el.tag.rsplit('}',1)[-1]
    controllers={c.get('id'): c.find('skin') for c in root.findall('./library_controllers/controller')}
    axis=root.findtext('asset/up_axis')
    up=np.eye(4)
    if axis=='Z_UP': up=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1]],dtype=float)
    geometries={g.get('id'):g.find('mesh') for g in root.findall('./library_geometries/geometry')}
    output=[]
    def geometry(id, matrix):
        mesh=geometries[id]; sources={}
        for source in mesh.findall('source'):
            array=source.find('float_array')
            if array is None: continue
            acc=source.find('./technique_common/accessor'); stride=int(acc.get('stride','1'))
            sources[source.get('id')]=floats(array.text).reshape((-1,stride))
        vertices={v.get('id'):v.find("input[@semantic='POSITION']").get('source')[1:] for v in mesh.findall('vertices')}
        positions=[]; normals=[]; uv=[]; uv1=[]; indices=[]; unique={}
        normal_matrix=np.linalg.inv(matrix[:3,:3]).T
        for primitive in mesh:
            if primitive.tag not in ('triangles','polylist','polygons'): continue
            inputs=primitive.findall('input'); stride=max(int(i.get('offset','0')) for i in inputs)+1
            def input_for(semantic,set='0'):
                return next((i for i in inputs if i.get('semantic')==semantic and i.get('set','0')==set),None)
            pi=input_for('VERTEX'); ni=input_for('NORMAL'); ti=input_for('TEXCOORD'); ti1=input_for('TEXCOORD','1')
            psource=vertices[pi.get('source')[1:]]
            def values(i, row, fallback):
                if i is None: return np.array(fallback,dtype=float)
                return sources[i.get('source')[1:]][row[int(i.get('offset','0'))]]
            for packed in primitive.findall('p'):
                rows=np.fromstring(packed.text,sep=' ',dtype=np.int64).reshape((-1,stride))
                sizes=[3]*(len(rows)//3) if primitive.tag=='triangles' else [len(rows)] if primitive.tag=='polygons' else list(np.fromstring(primitive.findtext('vcount'),sep=' ',dtype=np.int64))
                cursor=0
                for size in sizes:
                    polygon=[]
                    for row in rows[cursor:cursor+size]:
                        key=(psource,tuple(row),tuple((i.get('semantic'),i.get('source'),i.get('set')) for i in inputs))
                        if key not in unique:
                            p=matrix @ np.append(sources[psource][row[int(pi.get('offset','0'))]][:3],1)
                            n=normal_matrix @ values(ni,row,[0,1,0])[:3]; n/=max(np.linalg.norm(n),1e-8)
                            t=values(ti,row,[0,0]); t1=values(ti1,row,t)
                            unique[key]=len(positions); positions.append(p[:3]); normals.append(n)
                            uv.append([t[0],1-t[1]]); uv1.append([t1[0],1-t1[1]])
                        polygon.append(unique[key])
                    for k in range(1,len(polygon)-1):
                        tri=[polygon[0],polygon[k],polygon[k+1]]
                        if np.linalg.det(matrix[:3,:3])<0: tri.reverse()
                        indices.extend(tri)
                    cursor+=size
        if positions: output.append({'p':np.array(positions),'n':np.array(normals),'uv':np.array(uv),'uv1':np.array(uv1),'indices':np.array(indices)})
    def node(el, parent):
        transform=np.eye(4)
        for child in el:
            m=np.eye(4); v=floats(child.text)
            if child.tag=='matrix': m=v.reshape((4,4))
            elif child.tag=='translate': m[:3,3]=v
            elif child.tag=='scale': m=np.diag([*v,1])
            elif child.tag=='rotate':
                a=v[:3]/max(np.linalg.norm(v[:3]),1e-8); angle=math.radians(v[3]); c=math.cos(angle); sn=math.sin(angle)
                skew=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]])
                m[:3,:3]=c*np.eye(3)+(1-c)*np.outer(a,a)+sn*skew
            else: continue
            transform=transform@m
        matrix=parent@transform
        for child in el:
            if child.tag=='instance_geometry': geometry(child.get('url')[1:],matrix)
            if child.tag=='instance_controller':
                skin=controllers[child.get('url')[1:]]
                bind=floats(skin.findtext('bind_shape_matrix'))
                geometry(skin.get('source')[1:],matrix @ (bind.reshape((4,4)) if len(bind)==16 else np.eye(4)))
            if child.tag=='node': node(child,matrix)
    scene=root.find('./library_visual_scenes/visual_scene')
    for el in scene.findall('node'): node(el,up)
    if not output: raise ValueError(f'Empty scene: {path}')
    return output

job=json.loads(Path(sys.argv[1]).read_text()); out=Path(job['output'])
manifest=json.loads((out/'manifest.json').read_text())
for model in job['models']:
    meshes=[]
    scenes=[]
    transforms=[]
    for part in model['parts']:
        if not part.get('posed'):
            for mesh in read_scene(part['mesh']): meshes.append((mesh,part))
            continue
        scene = read_posed_scene(part['mesh'], part.get('pose'))
        parent = part.get('parent')
        placement = np.eye(4)
        if parent is not None:
            placement = transforms[parent].copy()
            socket = part['attachment']
            if socket != 'root':
                # The source actor distinguishes a loaded stone from the fired projectile.
                if socket == 'loaded-projectile' and socket not in scenes[parent].sockets:
                    socket = 'projectile'
                if socket not in scenes[parent].sockets:
                    raise ValueError(f"Missing socket {socket} on {model['parts'][parent]['actor']}")
                placement = placement @ scenes[parent].sockets[socket] @ np.linalg.inv(scene.axis)
        if part.get('scale'):
            placement = placement @ np.diag([part['scale']]*3 + [1])
        scenes.append(scene)
        transforms.append(placement)
        for mesh in scene.meshes:
            mesh['p'] = (placement @ np.column_stack([mesh['p'], np.ones(len(mesh['p']))]).T).T[:,:3]
            mesh['n'] = (np.linalg.inv(placement[:3,:3]).T @ mesh['n'].T).T
            mesh['n'] /= np.maximum(np.linalg.norm(mesh['n'], axis=1, keepdims=True), 1e-8)
            meshes.append((mesh,part))
    points=np.concatenate([m['p'] for m,_ in meshes]); lo=points.min(axis=0); hi=points.max(axis=0)
    width=max(hi[0]-lo[0],hi[2]-lo[2]); origin=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])
    doc={'asset':{'version':'2.0','generator':'Empires of Earth static COLLADA converter','copyright':'Wildfire Games — CC-BY-SA-3.0'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'buffers':[]}
    binary=bytearray(); triangles=0
    def accessor(data,kind,component=5126):
        arr=np.array(data,dtype='<f4' if component==5126 else '<u4'); idx=len(doc['accessors']); view=len(doc['bufferViews'])
        doc['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':arr.nbytes})
        binary.extend(arr.tobytes()); binary.extend(b'\0'*((-len(binary))%4))
        entry={'bufferView':view,'componentType':component,'count':len(arr),'type':kind}
        if kind=='VEC3': entry.update({'min':arr.min(axis=0).tolist(),'max':arr.max(axis=0).tolist()})
        doc['accessors'].append(entry); return idx
    for mesh,part in meshes:
        mesh['p']=(mesh['p']-origin)/width
        attrs={'POSITION':accessor(mesh['p'],'VEC3'),'NORMAL':accessor(mesh['n'],'VEC3'),'TEXCOORD_0':accessor(mesh['uv'],'VEC2'),'TEXCOORD_1':accessor(mesh['uv1'],'VEC2')}
        index=accessor(mesh['indices'],'SCALAR',5125); mid=len(doc['meshes']); triangles+=len(mesh['indices'])//3
        extras={'texture':part['texture'],'alphaCutout':part['alpha']}
        if 'normal' in part: extras['normalTexture']=part['normal']
        if 'ao' in part: extras['aoTexture']=part['ao']
        doc['meshes'].append({'primitives':[{'attributes':attrs,'indices':index}]})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']));doc['nodes'].append({'mesh':mid,'name':f"{model['id']}-{mid}",'extras':extras})
    doc['buffers']=[{'byteLength':len(binary)}]
    payload=json.dumps(doc,separators=(',',':')).encode();payload+=b' '*((-len(payload))%4)
    data=struct.pack('<III',0x46546c67,2,28+len(payload)+len(binary))+struct.pack('<II',len(payload),0x4e4f534a)+payload+struct.pack('<II',len(binary),0x004e4942)+binary
    (out/'models'/f"{model['id']}.glb").write_bytes(data)
    manifest['models'][model['id']].update({'triangles':triangles,'height':float((hi[1]-lo[1])/width)})
    print(f"CONVERTED {model['id']}: {triangles} triangles, {len(data)} bytes")
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
