const base = "https://sxurwurncwgbudxsxsvk.supabase.co";
const categories = {CHAN:"Чани",SPA:"SPA",JEEP_TOUR:"Джип-тури",MARKET:"Ринки",TRIP:"Екскурсії",DAIRY:"Сироварні",SKI:"Лижі",MASSAGE:"Масаж",BAR:"Бари",NATURE:"Природа",RESTAURANT:"Ресторани"};

function distance(lat, lon) {
  if (lat == null || lon == null) return null;
  const rad = Math.PI / 180, origin = 48.36;
  const a = Math.sin((lat-origin)*rad/2)**2 + Math.cos(origin*rad)*Math.cos(lat*rad)*Math.sin((lon-24.41)*rad/2)**2;
  return Math.round(12742*Math.asin(Math.sqrt(a))*10)/10;
}

function mapService(row) {
  const pay = [];
  if (row.cash_allowed) pay.push("Готівка");
  if (row.pos_terminal_allowed) pay.push("Картка");
  if (row.c2c_allowed) pay.push("Переказ");
  return {
    ...row, pay, cat:categories[row.type] || row.type || "Інше",
    km:distance(row.latitude,row.longitude),
    photo:base+"/storage/v1/object/public/service_images/"+encodeURIComponent(row.id)+"/",
    price:row.base_price === 0 ? "Безкоштовно" : row.base_price == null ? "Ціна за запитом" : row.base_price+" грн"+({PerPeoplePerHour:" / особу за годину",PerService:" / послугу"}[row.price_unit] || "")
  };
}

export async function catalog() {
  const rows = new Map();
  let offset = 0;
  do {
    const response = await fetch(base+"/functions/v1/porada-preview-catalog?offset="+offset,{signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error("Catalog HTTP "+response.status);
    const {items,next} = await response.json();
    if (!Array.isArray(items) || (next!==null && !(Number.isInteger(next) && next>offset))) throw Error("Unexpected catalog page");
    for (const item of items) rows.set(item.id,mapService(item));
    offset = next;
  } while (offset!==null);
  return [...rows.values()];
}

export const bands = {
  budget: {
    "Безкоштовно": x=>x.base_price===0,
    "До 500 грн": x=>x.base_price>0 && x.base_price<=500,
    "501–1 000 грн": x=>x.base_price>500 && x.base_price<=1000,
    "Понад 1 000 грн": x=>x.base_price>1000
  },
  stars: {
    "4,5–5": x=>x.rating_count>0 && x.rating>=4.5,
    "4–4,49": x=>x.rating_count>0 && x.rating>=4 && x.rating<4.5,
    "До 4": x=>x.rating_count>0 && x.rating<4,
    "Без оцінок": x=>!x.rating_count
  }
};
function any(values,test){
  return !values?.length || [values].flat().some(test);
}
export function select(rows,term,category,filters,order) {
  const query = term.trim().toLowerCase();
  const results = rows.filter(x =>
    any(category,v=>v===x.cat) &&
    any(filters.city,v=>v===x.city) &&
    any(filters.pay,v=>x.pay.includes(v)) &&
    any(filters.budget,v=>bands.budget[v](x)) &&
    any(filters.stars,v=>bands.stars[v](x)) &&
    (!filters.cost || (x.base_price!=null && x.base_price<=+filters.cost)) &&
    (!filters.rating || x.rating>=+filters.rating) &&
    (!filters.km || (x.km!=null && x.km<=+filters.km)) &&
    [x.name,x.city,x.cat,x.description,x.address].join(" ").toLowerCase().includes(query)
  );
  const compare = [
    (a,b)=>a.name.localeCompare(b.name,"uk"),
    (a,b)=>(a.base_price??Infinity)-(b.base_price??Infinity),
    (a,b)=>(b.rating??0)-(a.rating??0),
    (a,b)=>(a.km??Infinity)-(b.km??Infinity)
  ];
  return results.sort(compare[order]);
}