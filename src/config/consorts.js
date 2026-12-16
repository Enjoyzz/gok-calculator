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


export function consortCharm(id, regionLevel) {
  const consort = consorts[id];
  if (!consort) return 0;
  return consort.baseCharm + regions[consort.regionId].baseCharm * (Number(regionLevel) || 0);
}
