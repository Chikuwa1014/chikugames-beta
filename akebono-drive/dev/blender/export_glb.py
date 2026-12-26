import bpy,sys
OUT='/tmp/drv/out/'
def load(n):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load('/mnt/project-files/akebono-mv/3d/assets/%s.blend'%n) as (a,b):
        b.objects=a.objects
    for o in b.objects:
        if o: bpy.context.scene.collection.objects.link(o)
def newmat(name,col,metal=0,rough=.5,emit=None,alpha=1):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Metallic'].default_value=metal; b.inputs['Roughness'].default_value=rough
    if emit:
        b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=1.0
    if alpha<1:
        b.inputs['Alpha'].default_value=alpha; m.surface_render_method='BLENDED'
    return m
def simple(slotname,paint):
    s=slotname.split('.')[0]
    if s.startswith('k_paint'): return newmat('paint',paint,.55,.28)
    if s=='k_glass': return newmat('glass',(.03,.05,.06),.9,.04,alpha=.72)
    if s=='k_glass_dark': return newmat('glass',(.01,.01,.01),.9,.04)
    if s=='k_lens_red': return newmat('lamp_red',(.5,.02,.01),0,.2,emit=(1,.05,.02))
    if s=='k_lens_garnish': return newmat('lamp_dark',(.1,.01,.01),0,.2)
    if s=='k_lens_head': return newmat('lamp_head',(.9,.9,.9),0,.1,emit=(1,.95,.85))
    if s=='k_lens_amber': return newmat('lamp_amber',(.8,.3,.02),0,.2,emit=(1,.45,.05))
    if s=='k_lens_clear': return newmat('lamp_clear',(.3,.3,.3),0,.2)
    return None
def process(o,ratio,paint):
    bpy.context.view_layer.objects.active=o
    d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio
    bpy.ops.object.modifier_apply(modifier='d')
    cache={}
    for i,sl in enumerate(o.material_slots):
        nm=sl.material.name.split('.')[0]
        if nm in cache: sl.material=cache[nm]; continue
        m=simple(nm,paint)
        if m is None:
            m=sl.material.copy()
            nt=m.node_tree; pb=nt.nodes.get('Principled BSDF')
            # 手続きでつながった入力は切って、既定値のまま
            if pb:
                for inp in pb.inputs:
                    for l in list(inp.links): nt.links.remove(l)
                pb.inputs['Emission Strength'].default_value=0
            m.name=nm
        cache[nm]=m; sl.material=m
    bpy.ops.object.shade_smooth()
    print(o.name,len(o.data.polygons),[s.material.name for s in o.material_slots])
def export(name,objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT+name+'.glb',use_selection=True,export_format='GLB',export_apply=False,export_image_format='NONE',export_materials='EXPORT')
load('car_hero')
body=bpy.data.objects['hero_body']; process(body,.17,(.02,.045,.14))
ws=[bpy.data.objects['wheel%d'%i] for i in range(4)]
for w in ws: process(w,.3,None)
export('hero',[body]+ws)
load('car_traffic')
cols={'sedan':(.35,.02,.02),'hatch':(.55,.55,.58),'van':(.6,.6,.55),'truck':(.35,.36,.38),'trailer':(.5,.5,.5)}
for k,c in cols.items():
    load('car_traffic')
    o=bpy.data.objects['traffic_'+k]; process(o,.3 if k not in('trailer','truck') else .35,c)
    export('t_'+k,[o])
