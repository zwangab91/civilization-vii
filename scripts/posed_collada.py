"""Bake an art-only COLLADA pose, preserving weighted skin and prop sockets."""
from dataclasses import dataclass
import math
import xml.etree.ElementTree as ET
import numpy as np


def numbers(text):
    return np.fromstring(text or '', sep=' ', dtype=np.float64)


def document(path):
    root = ET.parse(path).getroot()
    for element in root.iter():
        element.tag = element.tag.rsplit('}', 1)[-1]
    return root


def source_data(root):
    result = {}
    for source in root.findall('source'):
        accessor = source.find('./technique_common/accessor')
        array = source.find('float_array')
        if array is not None:
            stride = int(accessor.get('stride', '1'))
            result[source.get('id')] = numbers(array.text).reshape((-1, stride))
        else:
            array = source.find('Name_array')
            if array is None:
                array = source.find('IDREF_array')
            if array is not None:
                result[source.get('id')] = (array.text or '').split()
    return result


def transform(node):
    matrix = np.eye(4)
    for element in node:
        if element.tag not in ('matrix', 'translate', 'rotate', 'scale'):
            continue
        value = numbers(element.text)
        part = np.eye(4)
        if element.tag == 'matrix':
            part = value.reshape((4, 4))
        elif element.tag == 'translate':
            part[:3, 3] = value
        elif element.tag == 'scale':
            part = np.diag([*value, 1])
        else:
            axis = value[:3] / max(np.linalg.norm(value[:3]), 1e-8)
            angle = math.radians(value[3])
            c, s = math.cos(angle), math.sin(angle)
            x, y, z = axis
            cross = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
            part[:3, :3] = c * np.eye(3) + (1-c) * np.outer(axis, axis) + s * cross
        matrix = matrix @ part
    return matrix


def animation_pose(path, sample=0):
    if not path:
        return {}
    root = document(path)
    aliases = {}
    for node in root.findall('.//visual_scene//node'):
        aliases[node.get('id')] = [node.get('id'), node.get('sid'), node.get('name')]
    pose = {}
    for animation in root.findall('.//animation'):
        sources = source_data(animation)
        samplers = {s.get('id'): s for s in animation.findall('sampler')}
        for channel in animation.findall('channel'):
            sampler = samplers.get(channel.get('source', '')[1:])
            if sampler is None:
                continue
            output = sampler.find("input[@semantic='OUTPUT']")
            if output is None:
                continue
            values = sources.get(output.get('source')[1:])
            if not isinstance(values, np.ndarray) or values.shape[1] != 16:
                continue
            value = values[min(sample, len(values)-1)].reshape((4, 4))
            target = channel.get('target').split('/')[0]
            for alias in aliases.get(target, [target]):
                if alias:
                    pose[alias] = value
    return pose


@dataclass
class Scene:
    meshes: list
    sockets: dict
    axis: np.ndarray


def read_scene(path, animation=None, sample=0):
    root = document(path)
    axis = np.eye(4)
    if root.findtext('asset/up_axis') == 'Z_UP':
        axis = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], dtype=float)
    pose = animation_pose(animation, sample)
    meshes = {g.get('id'): g.find('mesh') for g in root.findall('./library_geometries/geometry')}
    skins = {c.get('id'): c.find('skin') for c in root.findall('./library_controllers/controller')}
    worlds, sockets, instances = {}, {}, []

    def visit(node, parent):
        local = next((pose[k] for k in [node.get('id'), node.get('sid'), node.get('name')] if k in pose), None)
        world = parent @ (transform(node) if local is None else local)
        for key in [node.get('id'), node.get('sid'), node.get('name')]:
            if key:
                worlds[key] = world
                if key.startswith(('prop-', 'prop_')):
                    sockets[key[5:]] = axis @ world
        for instance in node:
            if instance.tag in ('instance_geometry', 'instance_controller'):
                instances.append((instance.tag, instance.get('url')[1:], world))
        for child in node.findall('node'):
            visit(child, world)

    scene = root.find('./library_visual_scenes/visual_scene')
    for node in scene.findall('node'):
        visit(node, np.eye(4))

    result = []
    for kind, identifier, instance_world in instances:
        skin = skins.get(identifier) if kind == 'instance_controller' else None
        mesh = meshes[skin.get('source')[1:] if skin is not None else identifier]
        sources = source_data(mesh)
        vertices = {v.get('id'): v.find("input[@semantic='POSITION']").get('source')[1:] for v in mesh.findall('vertices')}
        skin_matrices = None
        matrix = axis @ instance_world
        if skin is not None:
            skin_sources = source_data(skin)
            binding = numbers(skin.findtext('bind_shape_matrix'))
            binding = binding.reshape((4, 4)) if len(binding) else np.eye(4)
            joints = skin.find('joints')
            names = skin_sources[joints.find("input[@semantic='JOINT']").get('source')[1:]]
            inverse_bind = skin_sources[joints.find("input[@semantic='INV_BIND_MATRIX']").get('source')[1:]].reshape((-1, 4, 4))
            joint_matrices = []
            for name, inverse in zip(names, inverse_bind):
                if name not in worlds:
                    raise ValueError(f'Unresolved skin joint {name} in {path}')
                joint_matrices.append(axis @ worlds[name] @ inverse @ binding)
            joint_matrices = np.array(joint_matrices)
            weights = skin.find('vertex_weights')
            inputs = weights.findall('input')
            stride = max(int(i.get('offset')) for i in inputs) + 1
            ji = weights.find("input[@semantic='JOINT']")
            wi = weights.find("input[@semantic='WEIGHT']")
            weight_values = skin_sources[wi.get('source')[1:]].ravel()
            rows = np.fromstring(weights.findtext('v'), sep=' ', dtype=int).reshape((-1, stride))
            skin_matrices, cursor = [], 0
            for count in np.fromstring(weights.findtext('vcount'), sep=' ', dtype=int):
                weighted, total = np.zeros((4, 4)), 0.0
                for row in rows[cursor:cursor+count]:
                    joint, weight = row[int(ji.get('offset'))], weight_values[row[int(wi.get('offset'))]]
                    if joint >= 0:
                        weighted += joint_matrices[joint] * weight
                        total += weight
                skin_matrices.append(weighted / total if total > 1e-8 else matrix @ binding)
                cursor += count

        positions, normals, uv, uv1, indices, unique = [], [], [], [], [], {}
        for primitive in mesh:
            if primitive.tag not in ('triangles', 'polylist', 'polygons'):
                continue
            inputs = primitive.findall('input')
            stride = max(int(i.get('offset', '0')) for i in inputs) + 1

            def field(semantic, set='0'):
                return next((i for i in inputs if i.get('semantic') == semantic and i.get('set', '0') == set), None)

            pi, ni, ti, ti1 = field('VERTEX'), field('NORMAL'), field('TEXCOORD'), field('TEXCOORD', '1')
            position_source = vertices[pi.get('source')[1:]]

            def value(i, row, fallback):
                return np.array(fallback) if i is None else sources[i.get('source')[1:]][row[int(i.get('offset', '0'))]]

            for packed in primitive.findall('p'):
                rows = np.fromstring(packed.text, sep=' ', dtype=int).reshape((-1, stride))
                sizes = [3] * (len(rows)//3) if primitive.tag == 'triangles' else [len(rows)] if primitive.tag == 'polygons' else np.fromstring(primitive.findtext('vcount'), sep=' ', dtype=int)
                cursor = 0
                for size in sizes:
                    polygon = []
                    for row in rows[cursor:cursor+size]:
                        key = (position_source, tuple(row), tuple((i.get('semantic'), i.get('source'), i.get('set')) for i in inputs))
                        if key not in unique:
                            source_index = row[int(pi.get('offset', '0'))]
                            vertex_matrix = matrix if skin_matrices is None else skin_matrices[source_index]
                            p = vertex_matrix @ np.append(sources[position_source][source_index][:3], 1)
                            n = np.linalg.inv(vertex_matrix[:3, :3]).T @ value(ni, row, [0, 1, 0])[:3]
                            n /= max(np.linalg.norm(n), 1e-8)
                            t, t1 = value(ti, row, [0, 0]), value(ti1, row, value(ti, row, [0, 0]))
                            unique[key] = len(positions)
                            positions.append(p[:3]); normals.append(n)
                            uv.append([t[0], 1-t[1]]); uv1.append([t1[0], 1-t1[1]])
                        polygon.append(unique[key])
                    for i in range(1, len(polygon)-1):
                        triangle = [polygon[0], polygon[i], polygon[i+1]]
                        if np.linalg.det(matrix[:3, :3]) < 0:
                            triangle.reverse()
                        indices.extend(triangle)
                    cursor += size
        if positions:
            result.append({'p': np.array(positions), 'n': np.array(normals), 'uv': np.array(uv), 'uv1': np.array(uv1), 'indices': np.array(indices)})
    if not result:
        raise ValueError(f'Empty scene: {path}')
    return Scene(result, sockets, axis)
