"""Render simulated public-area CCTV plates from the reference Blender scene."""
from pathlib import Path
import bpy
from mathutils import Vector

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.render.resolution_x = 480
scene.render.resolution_y = 270
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'

for ident, origin, target in [
    ('cam-tenis',(-10,11,6),(-5,5,0)),
    ('cam-acceso',(-28,-25,6),(-20,-21,0)),
    ('cam-hoyo',(-25,3,6),(-18,0,0)),
]:
    cam = bpy.data.objects.new(ident+' render', bpy.data.cameras.new(ident+' lente'))
    scene.collection.objects.link(cam)
    cam.location = origin
    cam.rotation_euler = (Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens = 26
    scene.camera = cam
    scene.render.filepath = str(Path('/tmp') / (ident+'.png'))
    bpy.ops.render.render(write_still=True)
