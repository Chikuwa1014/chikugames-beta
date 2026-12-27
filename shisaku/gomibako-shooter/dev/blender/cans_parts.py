"""ほかのスクリプトでも使う部品"""
from kit import *


def paperball(r, m, seed=0, loc=(0, 0, 0)):
    """まるめた紙"""
    from mathutils import noise
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); off = Vector((seed * 3.1, seed * 1.7, seed))
    for v in me.vertices:
        p = v.co / r; d = noise.voronoi(p * 1.9 + off)[0]; v.co *= 0.8 + 0.42 * min(1, (d[1] - d[0]) * 1.1) * 0.6 + 0.12 * noise.noise(p * 4 + off)
    me.polygons.foreach_set('use_smooth', [False] * len(me.polygons)); return place(o, loc)
