export const TULT_COORDS = {
  name: "Telkom University Landmark Tower (TULT)",
  lat: -6.969282,
  lng: 107.628157,
  maxRadiusMeters: 100,
};

export function getDistanceFromTULT(lat, lng) {
  const R = 6371e3;
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat - TULT_COORDS.lat);
  const dLng = toRad(lng - TULT_COORDS.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(TULT_COORDS.lat)) *
      Math.cos(toRad(lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function checkLocationWithinTULT(lat, lng) {
  const distance = getDistanceFromTULT(lat, lng);
  return {
    distance,
    isAllowed: distance <= TULT_COORDS.maxRadiusMeters,
    maxRadius: TULT_COORDS.maxRadiusMeters,
  };
}