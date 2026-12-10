import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {LocateFixed,Minus,Plus,RotateCcw} from 'lucide-react';

export default function Twin({selected,interior,onSelect,markers=[],children}) {
  const host=useRef(null), engine=useRef(null), select=useRef(onSelect);
  const [status,setStatus]=useState('Cargando el recinto…');
  const [anchors,setAnchors]=useState({});
  select.current=onSelect;
  useEffect(()=>{
    const root=host.current;
    let renderer;
    try {renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}
    catch {setStatus('WebGL no disponible en este navegador.');return;}
    let disposed=false, model, frame, pointer, desired;
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(36,1,.1,350);
    camera.position.set(-53,62,81);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=true;
    controls.maxPolarAngle=Math.PI*.49;
    controls.minDistance=6;
    controls.maxDistance=180;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.35;
    root.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight('#e4eed7','#ac977c',2.2));
    const sun=new THREE.DirectionalLight('#fff2cb',3.2);
    sun.position.set(-30,65,24);
    scene.add(sun);
    const grid=new THREE.GridHelper(230,70,0x4b594c,0x374339);
    grid.position.y=-2;
    grid.material.transparent=true;
    grid.material.opacity=.28;
    scene.add(grid);
    const objects={}, roofs=[];
    const resize=new ResizeObserver(()=>{
      const {clientWidth:w,clientHeight:h}=root;
      if(w&&h){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);}
    });
    resize.observe(root);
    const ray=new THREE.Raycaster();
    renderer.domElement.onpointerdown=e=>{pointer=[e.clientX,e.clientY]};
    renderer.domElement.onpointerup=e=>{
      if(!pointer||Math.hypot(pointer[0]-e.clientX,pointer[1]-e.clientY)>5||!model)return;
      const bounds=root.getBoundingClientRect();
      ray.setFromCamera({x:(e.clientX-bounds.left)/bounds.width*2-1,y:1-(e.clientY-bounds.top)/bounds.height*2},camera);
      for(const hit of ray.intersectObject(model,true)){
        let o=hit.object;
        while(o&&!o.userData.entityId)o=o.parent;
        if(o?.userData.entityId){select.current(o.userData.entityId);break;}
      }
    };
    const transition=(target,position)=>{
      if(matchMedia('(prefers-reduced-motion: reduce)').matches){controls.target.copy(target);camera.position.copy(position);}
      else desired={target,position};
    };
    controls.addEventListener('start',()=>{desired=null;});
    engine.current={
      cutaway(id){for(const o of roofs)o.visible=o.userData.cutaway!==id;},
      focus(id){
        if(!id){transition(new THREE.Vector3(),new THREE.Vector3(-53,62,81));return;}
        const target=objects[id]?.getWorldPosition(new THREE.Vector3());
        if(target) transition(target,target.clone().add(new THREE.Vector3(-10,16,22)));
      },
      zoom(scale){camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);},
    };
    function draw(){
      if(desired){
        controls.target.lerp(desired.target,.09);
        camera.position.lerp(desired.position,.09);
        if(camera.position.distanceTo(desired.position)<.02)desired=null;
      }
      controls.update();
      renderer.render(scene,camera);
      for(const node of root.parentElement?.querySelectorAll('[data-pin]')??[]){
        const o=objects[node.dataset.pin];
        if(!o)continue;
        const point=o.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,1.1,0)).project(camera);
        node.style.left=(point.x*.5+.5)*100+'%';
        node.style.top=(-point.y*.5+.5)*100+'%';
        node.hidden=point.z>1||Math.abs(point.x)>.94||Math.abs(point.y)>.9;
      }
      frame=requestAnimationFrame(draw);
    }
    const release=asset=>asset.traverse(o=>{o.geometry?.dispose();const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m?.dispose());});
    new GLTFLoader().load(import.meta.env.BASE_URL+'media/ctgc.glb',gltf=>{
      if(disposed){release(gltf.scene);return;}
      model=gltf.scene;
      model.traverse(o=>{if(o.userData.entityId)objects[o.userData.entityId]=o;if(o.userData.cutaway)roofs.push(o);});
      scene.add(model);
      setAnchors({...objects});
      setStatus('');
    },undefined,()=>{if(!disposed)setStatus('No se pudo cargar el modelo 3D.');});
    draw();
    return ()=>{
      disposed=true;cancelAnimationFrame(frame);resize.disconnect();
      if(model)release(model);
      grid.geometry.dispose();grid.material.dispose();controls.dispose();renderer.dispose();renderer.domElement.remove();
      engine.current=null;
    };
  },[]);
  useEffect(()=>{if(selected)engine.current?.focus(selected);},[selected,anchors]);
  useEffect(()=>{engine.current?.cutaway(interior);},[interior,anchors]);
  return <div className="scene">
    <div ref={host} className="canvas" aria-label="Gemelo digital navegable de CTGC"/>
    {status&&<p className="scene-status">{status}</p>}
    {markers.filter(m=>anchors[m.id]).map(m=><button className={'pin '+(m.warning?'warn':m.heat?'heat':'')} data-pin={m.id} key={m.id} onClick={()=>onSelect(m.id)}>{m.name}{m.heat?' · '+m.heat:''}</button>)}
    {children}
    <div className="scene-controls">
      <button title="Acercar" onClick={()=>engine.current?.zoom(.83)}><Plus size={17}/></button>
      <button title="Alejar" onClick={()=>engine.current?.zoom(1.2)}><Minus size={17}/></button>
      <button title="Enfocar selección" onClick={()=>engine.current?.focus(selected)}><LocateFixed size={17}/></button>
      <button title="Vista general" onClick={()=>engine.current?.focus(null)}><RotateCcw size={16}/></button>
    </div>
  </div>;
}
