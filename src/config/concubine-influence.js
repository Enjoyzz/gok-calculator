// Умения влияния наложниц: сколько нужно близости И обаяния (каждого), чтобы открыть умение.
// Строка — ряд умений (сверху вниз), в ряду 4 умения (слева направо).
export const SKILLS_PER_ROW = 4;
export const MAX_SKILL_BONUS = 20; // %

export const influenceRequirements = [
  [0, 0, 20, 60],
  [100, 140, 180, 220],
  [260, 300, 440, 580],
  [720, 860, 1000, 1140],
  [1740, 2340, 2940, 3540],
  [4140, 4740, 5340, 5940],
  [6540, 7140, 8340, 9540],
  [10740, 11940, 13140, 14340],
  [16140, 17940, 19740, 22140],
  [24540, 26940, 29340, 31740],
];

// значения, выделенные красным в исходной таблице
export const markedRequirements = [3540, 4140, 4740, 7140, 8340, 29340, 31740];

export const BONUS_PER_LEVEL = 0.2; // %

export const MAX_SKILL_LEVEL = 100;

// Стоимость повышения до уровня x: ⌊1,1x³ + 4x² + 5x⌋.
// Считаем в десятых долях, чтобы не зависеть от погрешности float.
export const influenceLevelCost = x =>
  x > 1 ? Math.floor((11 * x ** 3 + 40 * x ** 2 + 50 * x) / 10) : 0;

// influenceLevelCosts[i] — стоимость повышения до уровня i + 1
export const influenceLevelCosts = Array.from(
  {length: MAX_SKILL_LEVEL},
  (_, i) => influenceLevelCost(i + 1),
);
