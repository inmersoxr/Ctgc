export const menuCategories = ['Entradas','Fuertes','Postres','Bebidas'];

const ingredients = [
  ['pastry-hoyo','Masa de empanada',24,'hoyo',55],['cheese-hoyo','Queso fresco',24,'hoyo',65],
  ['tart-hoyo','Tartaleta de maracuyá',14,'hoyo',180],['mint-hoyo','Limón y hierbabuena',30,'hoyo',50],
  ['toast-snack','Pan tostado',20,'snack',45],['avocado-snack','Aguacate y tomate',20,'snack',95],
  ['wrap-snack','Tortilla y vegetales',16,'snack',80],['chicken-snack','Pollo a la parrilla',16,'snack',175],
  ['coffee-snack','Café y leche',32,'snack',65]
];

const additions = [
  ['empanada','Empanadas de queso','hoyo','Entradas','Calientes',580,{ 'pastry-hoyo':1,'cheese-hoyo':1 },
    'Dos empanadas doradas con ají de la casa.',true],
  ['tarta','Tarta de maracuyá','hoyo','Postres','Fríos',720,{'tart-hoyo':1},
    'Tartaleta con crema de maracuyá.',true],
  ['limonada','Limonada con hierbabuena','hoyo','Bebidas','Bar',390,{'mint-hoyo':1},
    'Limón fresco, hielo y hojas de hierbabuena.',true],
  ['tostada','Tostada de aguacate','snack','Entradas','Fríos',620,{'toast-snack':1,'avocado-snack':1},
    'Pan tostado con aguacate, tomate y semillas.',true],
  ['wrap','Wrap de pollo','snack','Fuertes','Parrilla',990,{'wrap-snack':1,'chicken-snack':1},
    'Tortilla de trigo con pollo y vegetales.',false],
  ['cappuccino','Cappuccino','snack','Bebidas','Bar',350,{'coffee-snack':1},
    'Espresso con leche cremosa.',true]
];

const presentation = {
  steak:{category:'Fuertes',description:'Lomo a la parrilla con papas andinas y hierbas.',image:'menu-lomo.webp'},
  fruits:{category:'Postres',description:'Selección de fruta fresca de temporada.',image:'menu-fruta.webp',vegetarian:true},
  fruits2:{category:'Postres',description:'Selección de fruta fresca de temporada.',image:'menu-fruta.webp',vegetarian:true}
};

export function addRestaurantCatalog(entities) {
  for(const id of ['beef','potato'])if(entities[id])entities[id].site??='hoyo';
  for (const [id,name,qty,site,unitCost] of ingredients) {
    entities[id]??={id,type:'stock',name,qty,site,unitCost,unit:'porciones'};
  }
  for (const [id,name,site,category,station,price,recipe,description,vegetarian] of additions) {
    entities[id]??={id,type:'dish',name,site,category,station,price,recipe,description,vegetarian,image:'menu-'+id+'.webp'};
  }
  for (const [id,fields] of Object.entries(presentation)) {
    if (entities[id]) for (const [field,value] of Object.entries(fields)) entities[id][field]??=value;
  }
}

export function menuRecommendation(dishes,available,category,vegetarian) {
  return dishes.filter(dish=>available(dish)&&(!vegetarian||dish.vegetarian))
    .find(dish=>!category||dish.category===category);
}
