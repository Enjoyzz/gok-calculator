export const regionList = [
  {id: 'mongolia', title: 'Монголия', baseCharm: 2},
  {id: 'siberia', title: 'Сибирь', baseCharm: 4},
  {id: 'tangut', title: 'Турменистан', baseCharm: 4},
];

export const regions = Object.fromEntries(regionList.map(r => [r.id, r]));

export const consorts = {
  bortei: {title: 'Bortei', regionId: 'mongolia', baseCharm: 100},
  аааа: {title: 'аааа', regionId: 'tangut', baseCharm: 100},
};


export const consortBaseCharm = (id) => consorts[id]?.baseCharm ?? 0;

export function regionCharm(id, regionLevel) {
  const region = regions[consorts[id]?.regionId];
  return (region?.baseCharm ?? 0) * (Number(regionLevel) || 0);
}

export const consortCharm = (id, regionLevel) =>
  consortBaseCharm(id) + regionCharm(id, regionLevel);
