export const families = [
  {id:'administration',name:'Administración',roles:['manager']},
  {id:'services',name:'Socios y servicios',roles:['membership','sports','events']},
  {id:'staff',name:'Personal',roles:['hr']},
  {id:'food',name:'Gastronomía',roles:['food','waiter','kitchen','pos']},
  {id:'finance',name:'Finanzas y abastecimiento',roles:['finance','purchase']},
  {id:'operations',name:'Operaciones e infraestructura',roles:['ops','cleaning','maintenance']},
  {id:'spatial',name:'Spatial Intelligence',roles:['security']}
];

export const familyFor = role => families.find(family=>family.roles.includes(role));
