const procedures={
  Riego:['Probar aspersor','Revisar presión'],
  Jardinería:['Revisar equipo de poda','Registrar mantenimiento de jardinería'],
  Hidráulica:['Comprobar recirculación','Registrar lectura de piscina'],
  Hípica:['Registrar alimentación y agua','Revisar casco','Inspeccionar establo'],
  Electricidad:['Inspeccionar tablero','Comprobar alimentación'],
  Climatización:['Comprobar ventilación','Inspeccionar unidad']
};

export function assetProcedures(asset) {
  return procedures[asset?.category]??['Inspección funcional','Mantenimiento preventivo'];
}
