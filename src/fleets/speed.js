import { ATTRIBUTES } from '../models/destroyable.js';

const { DRIVES } = ATTRIBUTES;

/** Each drive level adds that share of the ship base speed. */
const DRIVE_BONUS = Object.freeze({
  [DRIVES.COMBUSTION]: 0.1,
  [DRIVES.IMPULSE]: 0.2,
  [DRIVES.HYPERSPACE]: 0.3,
  [DRIVES.NONE]: 0,
});

/** The research id backing each drive, handy to look the level up. */
const DRIVE_RESEARCH = Object.freeze({
  [DRIVES.COMBUSTION]: 115,
  [DRIVES.IMPULSE]: 117,
  [DRIVES.HYPERSPACE]: 118,
});

function driveLevel(drives, drive) {
  if (!Object.hasOwn(DRIVE_BONUS, drive)) {
    throw new Error(`unknown drive ${drive}`);
  }

  // eslint-disable-next-line security/detect-object-injection -- drive is a known key
  const level = drives?.[drive] ?? 0;

  if (!Number.isInteger(level) || level < 0) {
    throw new Error(`drives.${drive} must be an integer >= 0, received ${level}`);
  }

  return level;
}

function assertBonus(bonus) {
  if (!Number.isFinite(bonus) || bonus < 0) {
    throw new Error(`speed bonus must be a number >= 0, received ${bonus}`);
  }
}

function speedWith(baseSpeed, drive, drives, bonus) {
  // eslint-disable-next-line security/detect-object-injection -- drive is a known key
  const speed = baseSpeed * (1 + DRIVE_BONUS[drive] * driveLevel(drives, drive) + bonus);

  // Shares like 1.2 + 0.1 are not exact in binary: 100 * 2.3 lands on
  // 229.999…, which a bare floor would turn into 229. Trim the noise first.
  return Math.floor(Math.round(speed * 1e6) / 1e6);
}

/**
 *
 * Return the drive a ship actually flies on, and the speed it reaches
 *
 * A few ships switch to a better drive once the matching technology is high
 * enough — a small cargo moves to the impulse drive at Impulse 5. When several
 * drives are available the ship uses whichever ends up fastest.
 *
 * `bonus` adds to the drive bonus, as a share of the base speed: the class
 * bonus that doubles a ship's speed is 1, a 5% life form bonus 0.05.
 * @param {import('../types.js').DestroyableEntry} ship An entry of models/destroyable.js
 * @param {import('../types.js').Drives} [drives] Drive levels
 * @param {number} [bonus] Extra speed, as a share of the base speed
 * @returns {{drive: string, speed: number, fuelConsumption: number}} The active drive
 */
function getActiveDrive(ship, drives = {}, bonus = 0) {
  if (!ship || !ship.drive) {
    throw new Error('expected an entry of models/destroyable.js');
  }

  assertBonus(bonus);

  const candidates = [
    { drive: ship.drive, speed: ship.speed, fuelConsumption: ship.fuelConsumption },
    ...(ship.driveUpgrades ?? [])
      .filter((upgrade) => driveLevel(drives, upgrade.drive) >= upgrade.minLevel),
  ];

  return candidates
    .map(({ drive, speed, fuelConsumption }) => ({
      drive,
      speed: speedWith(speed, drive, drives, bonus),
      fuelConsumption,
    }))
    .reduce((best, candidate) => (candidate.speed > best.speed ? candidate : best));
}

/**
 *
 * Return the speed of a ship, drive technologies included
 * @param {import('../types.js').DestroyableEntry} ship An entry of models/destroyable.js
 * @param {import('../types.js').Drives} [drives] Drive levels
 * @param {number} [bonus] Extra speed, as a share of the base speed (class, life forms)
 * @returns {number} The speed the ship flies at
 */
function getShipSpeed(ship, drives = {}, bonus = 0) {
  return getActiveDrive(ship, drives, bonus).speed;
}

/**
 *
 * Return the speed of a whole fleet, which is the speed of its slowest ship
 *
 * Each entry may carry its own `speedBonus` (class, life forms).
 * @param {import('../types.js').FleetEntry[]} fleet The ships taking off
 * @param {import('../types.js').Drives} [drives] Drive levels
 * @returns {number} The fleet speed
 */
function getFleetSpeed(fleet, drives = {}) {
  if (!Array.isArray(fleet) || fleet.length === 0) {
    throw new Error('fleet must be a non empty array of { ship, count }');
  }

  const speeds = fleet
    .filter(({ count }) => count > 0)
    .map(({ ship, speedBonus = 0 }) => getShipSpeed(ship, drives, speedBonus));

  if (speeds.length === 0) {
    throw new Error('fleet must hold at least one ship with a count above 0');
  }

  return Math.min(...speeds);
}

export {
  getActiveDrive, getFleetSpeed, DRIVE_BONUS, DRIVE_RESEARCH,
};
export default getShipSpeed;
