// Обычные умения наложниц. cost(e) — мудрость для повышения с уровня e на e + 1.
const commonCost = e => Math.round((6 * e ** 3 + 15 * e ** 2 + 1275 * e + 7500) / 1250);

export const concubineSkills = [
  {id: 'skill1', name: 'Навык 1', description: '+150 к основному и самому слабому атрибуту', bonus: l => `+${150 * l}`, cost: commonCost},
  {id: 'skill2', name: 'Навык 2', description: '+150 к двум другим атрибутам',  bonus: l => `+${150 * l}`, cost: commonCost},
  {
    id: 'skill3', name: 'Навык 3',  description: '+300 ко всем атрибутам', bonus: l => `+${300 * l}`,
    cost: e => Math.round((9 * e ** 3 + 30 * e ** 2 + 5150 * e + 5500) / 500),
  },
  {
    id: 'skill4', name: 'Навык 4',  description: '+1% к основному атрибуту',  bonus: l => `+${l}%`,
    cost: e => Math.round((24 * e ** 3 + 560 * e ** 2 + 515 * e + 5000) / 50),
  },
];
