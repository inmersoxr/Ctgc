import React,{useEffect,useRef} from 'react';
import {
  CalendarDays, Check, ChefHat, ChevronRight, Flag,
  LayoutGrid, Radio, Shield, Sparkles, UserRound, Users, Utensils, Wallet, Warehouse,
  Wrench, X, ChartNoAxesCombined, Network, HandPlatter, CreditCard
} from 'lucide-react';
import {roles} from './world.mjs';

const groups=[
  ['Dirección y operación',[
    ['ops',Radio,'Gemelo 3D, actividad e instalaciones'],
    ['manager',ChartNoAxesCombined,'Presupuestos, documentos y auditoría'],
    ['finance',Wallet,'Ingresos, egresos y conciliación'],
    ['hr',Network,'Turnos, asistencia y nómina']
  ]],
  ['Experiencia y servicios',[
    ['member',UserRound,'Carnet, reservas y servicios'],
    ['membership',Users,'Familias, beneficios e invitados'],
    ['sports',CalendarDays,'Agenda deportiva y academias'],
    ['events',Flag,'Salones, catering y coordinación']
  ]],
  ['Gastronomía',[
    ['food',Utensils,'Cartas, recetas y existencias'],
    ['waiter',HandPlatter,'Mesas, comandas y servicio'],
    ['kitchen',ChefHat,'Preparación por estación'],
    ['pos',CreditCard,'Liquidaciones y cierre de caja']
  ]],
  ['Infraestructura',[
    ['purchase',Warehouse,'Compras, inventario y recepción'],
    ['cleaning',Sparkles,'Tareas y disponibilidad de espacios'],
    ['maintenance',Wrench,'Activos, órdenes e inspecciones'],
    ['security',Shield,'Accesos, cámaras e incidencias']
  ]]
];

export default function AppMenu({role,onChoose,onClose}) {
  const dialog=useRef(null);

  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>{if(node.open)node.close();};
  },[]);

  return <dialog ref={dialog} className="launcher" aria-labelledby="launcher-title"
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{
      if(event.target!==event.currentTarget)return;
      const bounds=event.currentTarget.getBoundingClientRect();
      if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onClose();
    }}>
    <header className="launcher-header">
      <span className="launcher-symbol"><LayoutGrid size={22}/></span>
      <div><h2 id="launcher-title">Aplicaciones del club</h2><p>Cambia de perfil y continúa en el mismo escenario.</p></div>
      <button className="icon" type="button" aria-label="Cerrar menú" onClick={onClose} autoFocus><X size={18}/></button>
    </header>
    <div className="launcher-groups">
      {groups.map(([title,apps])=><section className="launcher-group" key={title} aria-label={title}>
        <h3>{title}</h3>
        <div className="launcher-grid">
          {apps.map(([id,Icon,description])=><button key={id} type="button" className="launcher-app"
            aria-current={role===id?'true':undefined} aria-label={roles[id]} onClick={()=>onChoose(id)}>
            <span className="launcher-app-icon"><Icon size={19}/></span>
            <span className="launcher-app-text"><b>{roles[id]}</b><small>{description}</small></span>
            {role===id?<Check size={15} aria-label="Aplicación actual"/>:<ChevronRight size={15} aria-hidden="true"/>}
          </button>)}
        </div>
      </section>)}
    </div>
  </dialog>;
}
