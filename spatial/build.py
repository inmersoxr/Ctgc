"""Generate the editable CTGC reference campus and its web geometry in Blender."""
from pathlib import Path
import json
import math
import random
import bpy

ROOT = Path(__file__).resolve().parents[1]
random.seed(51)
bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    return mat

grass = material('Césped', (.16,.29,.075))
grass2 = material('Bermuda', (.25,.38,.11))
green = material('Green', (.36,.52,.15))
ground = material('Suelo', (.086,.134,.062))
path = material('Caminería', (.48,.45,.32))
wall = material('Piedra', (.6,.56,.42))
roof = material('Cubierta', (.25,.13,.075))
clay = material('Arcilla', (.53,.21,.095))
water = material('Agua', (.06,.4,.48))
ink = material('Asfalto', (.095,.117,.107))
line = material('Líneas', (.8,.8,.63))
foliage = [material('Árbol '+str(i), c) for i,c in enumerate(((.12,.25,.05),(.22,.35,.07),(.28,.4,.095)))]

def box(name, x, y, w, d, h, mat, z=0, parent=None, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z+h/2))
    o = bpy.context.object
    o.name = name
    o.dimensions = (w,d,h)
    o.rotation_euler.z = angle
    o.data.materials.append(mat)
    o.parent = parent
    return o

def ellipse(name,x,y,w,d,h,mat,z=.02,parent=None,angle=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=1, depth=h,location=(x,y,z+h/2))
    o=bpy.context.object
    o.name=name
    o.scale=(w/2,d/2,1)
    o.rotation_euler.z=angle
    o.data.materials.append(mat)
    o.parent=parent
    return o

box('Base del recinto',0,0,61,53,1.7,ground,-1.8)
box('Terreno',0,0,61,53,.15,grass,-.16)
for x,y,w,d in [(-27,0,1.3,43),(-13,0,1.3,49),(1,0,1.0,48),(-10,-20,37,1),(-10,0,37,1),(-4,19,48,1)]:
    box('Sendero',x,y,w,d,.025,path)
for ident,name,kind,x,y,w,d in json.loads((ROOT/'src/sites.json').read_text()):
    anchor=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(anchor)
    anchor.location=(x,y,0)
    anchor['entityId']=ident
    if ident == 'golf':
        ellipse('Zona golf',0,0,w,d,.05,grass2,parent=anchor)
        for i in range(9):
            a=i*2.39
            gx=math.sin(a)*8
            gy=-13+i*3.2
            ellipse(f'Calle {i+1}',gx,gy,7,3.9,.05,green,z=.08,parent=anchor,angle=a)
            ellipse('Green',gx+1,gy,2.6,2.1,.08,grass2,z=.12,parent=anchor)
            ellipse('Búnker',gx-1.6,gy-.9,1.25,.6,.05,path,z=.15,parent=anchor)
            box('Asta',gx+1,gy,.04,.04,.75,line,.16,anchor)
            box('Bandera',gx+1.2,gy,.4,.06,.24,clay,.65,anchor)
    elif ident in ('tenis','cubierta','racquet','futbol','basket','hipica','driving','mini','parking','piscina','juegos'):
        surface = {'piscina':water,'tenis':clay,'cubierta':clay,'parking':ink,'hipica':path,'racquet':clay,'basket':clay}.get(ident,grass2)
        box('Base',0,0,w,d,.16,path,parent=anchor)
        box('Superficie',0,0,w-.55,d-.55,.05,surface,.16,anchor)
        if ident in ('tenis','racquet','cubierta','futbol','basket','piscina','parking'):
            count = {'tenis':4,'cubierta':2,'racquet':2,'piscina':5,'parking':10}.get(ident,1)
            for i in range(count):
                cx=(i-(count-1)/2)*w/count
                for side in (-1,1):
                    box('Línea',cx,side*(d-.9)/2,w/count-.35,.055,.012,line,.22,anchor)
                box('Línea lateral',cx,0,.055,d-.9,.012,line,.22,anchor)
                if ident in ('tenis','racquet','cubierta'):
                    box('Red',cx,0,w/count-.4,.035,.35,ink,.22,anchor)
        if ident=='cubierta':
            for px in (-w/2,w/2):
                for py in (-d/2,d/2):
                    box('Pilar',px,py,.16,.16,2.7,wall,parent=anchor)
            box('Marquesina',0,d/4,w,d/2,.18,roof,2.7,anchor)
    else:
        h=2.5 if ident in ('club','salon') else 1.65
        box('Edificio',0,0,w,d,h,wall,parent=anchor)
        lid = box('Cubierta',0,0,w+.35,d+.35,.23,roof,h,anchor)
        if ident in ('club','hoyo','salon','cocina'):
            lid['cutaway'] = ident
            # Lower shell and individual partitions allow a roof-off operational view.
            shell = next(o for o in anchor.children if o.name.startswith('Edificio'))
            shell.scale.z *= .11
            shell.location.z = h*.055
            for side in (-1,1):
                box('Muro lateral',side*(w/2-.07),0,.14,d,h,wall,parent=anchor)
                box('Muro longitudinal',0,side*(d/2-.07),w,.14,h*.65,wall,parent=anchor)
            for i in range(3):
                table = ellipse('Mesa',i*w/4-w/4,0,.62,.62,.1,roof,z=.56,parent=anchor)
                box('Base de mesa',i*w/4-w/4,0,.14,.14,.56,roof,parent=anchor)
                if ident == 'hoyo' and i == 1:
                    table['entityId'] = 'mesa'
            if ident == 'cocina':
                box('Estación de preparación',0,1,w*.7,.5,.8,ink,parent=anchor)
        for j in range(int(w)):
            box('Ventanal',j-int(w)/2+.5,-d/2-.015,.57,.05,.76,ink,.48,anchor)
for i in range(105):
    x,y=random.uniform(-29,29),random.uniform(-25,25)
    if any(abs(x-a)<w/2+.5 and abs(y-b)<d/2+.5 for _,_,_,a,b,w,d in json.loads((ROOT/'src/sites.json').read_text())):
        continue
    h=random.uniform(.85,2.1)
    box('Tronco',x,y,.13,.13,h,roof)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=h*.54,location=(x,y,h))
    bpy.context.object.data.materials.append(random.choice(foliage))
for ident,x,y in [('asset1',-9,-17),('asset2',20,-8),('asset3',-3,-23),('asset4',-18,-15),('asset5',6,3),('asset6',-6,5),('horse1',-22,11),('sensor1',-7,-15)]:
    obj = box(ident,x,y,.45,.45,.55,wall,z=.28)
    obj['entityId'] = ident
for ident,x,y in [('cam-tenis',-5,9),('cam-acceso',-27,-19),('cam-hoyo',-18,3)]:
    cam=bpy.data.objects.new(ident,None)
    bpy.context.collection.objects.link(cam)
    cam.location=(x,y,2.7)
    cam['entityId']=ident
    box('Cámara CCTV',0,0,.3,.46,.22,wall,parent=cam)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'spatial/CTGC.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/media/ctgc.glb'),export_format='GLB',export_extras=True)
