import React,{useEffect,useRef,useState} from 'react';
import {
  Activity, ArrowLeft, CalendarDays, ChartNoAxesCombined, Check, ChefHat, ChevronRight, CreditCard,
  Flag, HandPlatter, LayoutGrid, Radio, Shield, Sparkles, UserRound, Users, Utensils, Wallet, Warehouse, Wrench, X
} from 'lucide-react';
import {families} from './applications.mjs';
import {roles} from './world.mjs';

const roleCards={
  manager:[ChartNoAxesCombined,'Organización, presupuestos y auditoría'],
  membership:[Users,'Familias, cuotas, convenios e invitaciones'],
  sports:[CalendarDays,'Reservas, agenda deportiva, clases y academias'],
  events:[Flag,'Salones, catering y coordinación'],
  hr:[Users,'Empleados, turnos, asistencia, asignaciones y nómina'],
  food:[Utensils,'Restaurantes, cartas, recetas e inventarios'],
  waiter:[HandPlatter,'Mesas, comandas y servicio'],
  kitchen:[ChefHat,'Preparación por estación'],
  pos:[CreditCard,'Liquidaciones y cierre de caja'],
  finance:[Wallet,'Libro de movimientos, cuentas y tesorería'],
  purchase:[Warehouse,'Compras, proveedores, inventario y recepción'],
  ops:[Activity,'Instalaciones, tareas, activos y gemelo operativo'],
  cleaning:[Sparkles,'Limpieza e inspección de espacios'],
  maintenance:[Wrench,'Órdenes, activos, jardinería y riego'],
  security:[Shield,'Videovigilancia, sensores, accesos e incidencias']
};
const familyIcons={
  administration:ChartNoAxesCombined,services:CalendarDays,staff:Users,food:Utensils,
  finance:Wallet,operations:Wrench,spatial:Radio
};

export default function AppMenu({role,onChoose,onClose}) {
  const dialog=useRef(null);
  const back=useRef(null);
  const selectedFamily=useRef(null);
  const [familyId,setFamily]=useState(null);
  const current=families.find(family=>family.id===familyId);

  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>{if(node.open)node.close();};
  },[]);
  useEffect(()=>{
    if(familyId)back.current?.focus();
    else if(selectedFamily.current)dialog.current.querySelector('[data-family='+selectedFamily.current+']')?.focus();
  },[familyId]);

  const choose=(id,title,Icon,description)=><button key={id} type="button" className="launcher-app"
    aria-current={role===id?'true':undefined} aria-label={title} onClick={()=>onChoose(id)}>
    <span className="launcher-app-icon"><Icon size={19}/></span>
    <span className="launcher-app-text"><b>{title}</b><small>{description}</small></span>
    {role===id?<Check size={15} aria-hidden="true"/>:<ChevronRight size={15} aria-hidden="true"/>}
  </button>;

  return <dialog ref={dialog} className="launcher family-launcher" aria-labelledby="launcher-title"
    onCancel={event=>{event.preventDefault();if(current)setFamily(null);else onClose();}}
    onClick={event=>{
      if(event.target!==event.currentTarget)return;
      const bounds=event.currentTarget.getBoundingClientRect();
      if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onClose();
    }}>
    <header className="launcher-header">
      {current?<button className="icon" type="button" ref={back} aria-label="Volver a las familias" onClick={()=>setFamily(null)}><ArrowLeft size={20}/></button>
        :<span className="launcher-symbol"><LayoutGrid size={22}/></span>}
      <div><h2 id="launcher-title">Aplicaciones del club</h2><p>{current?.name??'Escenario local · elige un área de trabajo o abre Mi Club.'}</p></div>
      <button className="icon" type="button" aria-label="Cerrar menú" onClick={onClose} autoFocus><X size={18}/></button>
    </header>
    {current?<section className="launcher-family-grid" aria-label={current.name}>
      {current.roles.map(id=>choose(id,roles[id],...roleCards[id]))}
    </section>:<div className="launcher-families">
      <section className="launcher-family-grid" aria-label="Familias administrativas">
        {families.map(family=>{
          const Icon=familyIcons[family.id];
          return <button key={family.id} type="button" className="launcher-family"
            aria-current={family.roles.includes(role)?'true':undefined}
            data-family={family.id} onClick={()=>{selectedFamily.current=family.id;setFamily(family.id);}}>
            <span className="launcher-app-icon"><Icon size={20}/></span><b>{family.name}</b><ChevronRight size={16} aria-hidden="true"/>
          </button>;
        })}
      </section>
      <section className="launcher-personal" aria-label="Aplicación personal">
        {choose('member','Mi Club',UserRound,'Agenda, reservas, familia y gastronomía')}
      </section>
    </div>}
  </dialog>;
}
