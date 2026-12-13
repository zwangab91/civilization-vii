"""Small authored fixtures verify skinning and socket transforms independently of 0 A.D."""
from pathlib import Path
import sys
import tempfile
import unittest
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from posed_collada import read_scene

IDENTITY = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1'


def source(identifier, values, stride=1, names=False):
    tag = 'Name_array' if names else 'float_array'
    count = len(values.split())
    return f'<source id="{identifier}"><{tag}>{values}</{tag}><technique_common><accessor count="{count//stride}" stride="{stride}"/></technique_common></source>'


def fixture(axis='Y_UP'):
    return f'''<COLLADA><asset><up_axis>{axis}</up_axis></asset>
    <library_geometries><geometry id="triangle"><mesh>
    {source('positions', '0 0 0 1 0 0 0 1 0', 3)}
    {source('normals', '0 0 1', 3)}
    {source('uv', '0 0 1 0 0 1', 2)}
    <vertices id="vertices"><input semantic="POSITION" source="#positions"/></vertices>
    <triangles count="1"><input semantic="VERTEX" source="#vertices" offset="0"/>
    <input semantic="NORMAL" source="#normals" offset="1"/><input semantic="TEXCOORD" source="#uv" offset="2"/>
    <p>0 0 0 1 0 1 2 0 2</p></triangles></mesh></geometry></library_geometries>
    <library_controllers><controller id="skin"><skin source="#triangle"><bind_shape_matrix>{IDENTITY}</bind_shape_matrix>
    {source('joints', 'J0 J1', names=True)}{source('inverse', IDENTITY+' '+IDENTITY, 16)}{source('weights', '1 0.5')}
    <joints><input semantic="JOINT" source="#joints"/><input semantic="INV_BIND_MATRIX" source="#inverse"/></joints>
    <vertex_weights count="3"><input semantic="JOINT" source="#joints" offset="0"/>
    <input semantic="WEIGHT" source="#weights" offset="1"/><vcount>1 1 2</vcount><v>0 0 1 0 0 1 1 1</v></vertex_weights>
    </skin></controller></library_controllers>
    <library_visual_scenes><visual_scene>
    <node id="J0" sid="J0"><matrix>{IDENTITY}</matrix><node id="prop-head" name="prop-head"><translate>0 1 1</translate></node></node>
    <node id="J1" sid="J1"><matrix>{IDENTITY}</matrix></node>
    <node id="mesh"><instance_controller url="#skin"/></node>
    </visual_scene></library_visual_scenes></COLLADA>'''


def animation():
    channels = []
    for joint, matrix in [('J0', '0 -1 0 2 1 0 0 0 0 0 1 0 0 0 0 1'), ('J1', '1 0 0 0 0 1 0 4 0 0 1 0 0 0 0 1')]:
        channels.append(f'''<animation>{source(joint+'-out',matrix,16)}
        <sampler id="{joint}-sampler"><input semantic="OUTPUT" source="#{joint}-out"/></sampler>
        <channel source="#{joint}-sampler" target="{joint}/transform"/></animation>''')
    return '<COLLADA><library_animations>'+''.join(channels)+'</library_animations></COLLADA>'


class PoseTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.mesh = Path(self.directory.name) / 'mesh.dae'
        self.clip = Path(self.directory.name) / 'clip.dae'
        self.mesh.write_text(fixture())
        self.clip.write_text(animation())

    def tearDown(self):
        self.directory.cleanup()

    def test_weighted_pose_and_attached_equipment_share_the_same_joint_space(self):
        scene = read_scene(self.mesh, self.clip)
        np.testing.assert_allclose(scene.meshes[0]['p'], [[2, 0, 0], [1, 4, 0], [0.5, 2.5, 0]])
        np.testing.assert_allclose(scene.sockets['head'][:3, 3], [1, 0, 1])
        np.testing.assert_allclose(scene.meshes[0]['uv'], [[0, 1], [1, 1], [0, 0]])
        np.testing.assert_allclose(np.linalg.norm(scene.meshes[0]['n'], axis=1), 1)

    def test_axis_conversion_applies_once_to_geometry_normals_and_sockets(self):
        self.mesh.write_text(fixture('Z_UP'))
        scene = read_scene(self.mesh, self.clip)
        np.testing.assert_allclose(scene.meshes[0]['p'], [[2, 0, 0], [1, 0, -4], [0.5, 0, -2.5]])
        np.testing.assert_allclose(scene.sockets['head'][:3, 3], [1, 1, 0])
        np.testing.assert_allclose(scene.meshes[0]['n'], [[0, 1, 0]]*3)

    def test_bind_pose_is_stable_and_missing_joints_fail_instead_of_losing_vertices(self):
        scene = read_scene(self.mesh)
        np.testing.assert_allclose(scene.meshes[0]['p'], [[0, 0, 0], [1, 0, 0], [0, 1, 0]])
        self.mesh.write_text(fixture().replace('J0 J1</Name_array>', 'J0 Missing</Name_array>'))
        with self.assertRaisesRegex(ValueError, 'Unresolved skin joint Missing'):
            read_scene(self.mesh, self.clip)


if __name__ == '__main__':
    unittest.main()
