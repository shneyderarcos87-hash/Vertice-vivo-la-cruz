import colombiaRaw from '../data/colombia.json';

export interface ColombiaDepartment {
  id: number;
  departamento: string;
  ciudades: string[];
}

export interface LocationScope {
  country: 'Colombia';
  department: string;
  municipality: string;
  address?: string;
}

export const DEFAULT_LOCATION: LocationScope = {
  country: 'Colombia',
  department: 'Nariño',
  municipality: 'La Cruz',
};

const ACTIVE_LOCATION_STORAGE_KEY = 'vv_active_location_v1';
const REGISTERED_LOCATION_STORAGE_KEY = 'vv_registered_location_v1';

// Ensure Bogotá D.C. is cleanly available as its own department option alongside the 32 departments
const normalizedRaw = (colombiaRaw as ColombiaDepartment[]).map((d) => ({
  ...d,
  ciudades: [...d.ciudades].sort((a, b) => a.localeCompare(b, 'es')),
}));

const hasBogotaDept = normalizedRaw.some((d) => normalizeGeoText(d.departamento).includes('bogota'));

export const COLOMBIA_DEPARTMENTS: ColombiaDepartment[] = (
  hasBogotaDept
    ? normalizedRaw
    : [
        ...normalizedRaw,
        { id: 99, departamento: 'Bogotá D.C.', ciudades: ['Bogotá D.C.'] },
      ]
).sort((a, b) => a.departamento.localeCompare(b.departamento, 'es'));

export function normalizeGeoText(raw?: string | null): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getMunicipalitiesByDepartment(department: string): string[] {
  const target = normalizeGeoText(department);
  const found = COLOMBIA_DEPARTMENTS.find(
    (d) => normalizeGeoText(d.departamento) === target
  );
  return found ? found.ciudades : [];
}

export function getLocationKey(loc: Pick<LocationScope, 'department' | 'municipality'>): string {
  const dept = normalizeGeoText(loc.department).replace(/\s+/g, '-') || 'narino';
  const muni = normalizeGeoText(loc.municipality).replace(/\s+/g, '-') || 'la-cruz';
  return `co:${dept}:${muni}`;
}

export function isSameLocation(
  a?: Pick<LocationScope, 'department' | 'municipality'> | null,
  b?: Pick<LocationScope, 'department' | 'municipality'> | null
): boolean {
  if (!a || !b) return false;
  return getLocationKey(a) === getLocationKey(b);
}

export function isDefaultLaCruz(loc?: Pick<LocationScope, 'department' | 'municipality'> | null): boolean {
  if (!loc) return true;
  return isSameLocation(loc, DEFAULT_LOCATION);
}

export function formatLocationLabel(loc?: Pick<LocationScope, 'department' | 'municipality'> | null): string {
  const target = loc || DEFAULT_LOCATION;
  if (normalizeGeoText(target.department) === normalizeGeoText(target.municipality)) {
    return target.municipality;
  }
  return `${target.municipality}, ${target.department}`;
}

export function formatVerticeBrandForLocation(
  loc?: Pick<LocationScope, 'department' | 'municipality'> | null
): string {
  return `Vértice Vivo ${formatLocationLabel(loc)}`;
}

export function getForumChannelForLocation(
  loc?: Pick<LocationScope, 'department' | 'municipality'> | null
): string {
  // Keep original La Cruz channel intact for continuity
  if (isDefaultLaCruz(loc)) return 'vv:foro:latinchat';
  return `vv:foro:${getLocationKey(loc || DEFAULT_LOCATION)}`;
}

export function loadActiveLocation(): LocationScope {
  try {
    const raw = localStorage.getItem(ACTIVE_LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocationScope>;
      if (parsed.department && parsed.municipality) {
        return {
          country: 'Colombia',
          department: parsed.department,
          municipality: parsed.municipality,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCATION;
}

export function saveActiveLocation(loc: LocationScope): void {
  try {
    localStorage.setItem(
      ACTIVE_LOCATION_STORAGE_KEY,
      JSON.stringify({
        country: 'Colombia',
        department: loc.department,
        municipality: loc.municipality,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function loadRegisteredLocation(): LocationScope | null {
  try {
    const raw = localStorage.getItem(REGISTERED_LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocationScope>;
      if (parsed.department && parsed.municipality) {
        return {
          country: 'Colombia',
          department: parsed.department,
          municipality: parsed.municipality,
          address: parsed.address,
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveRegisteredLocation(loc: LocationScope | null): void {
  try {
    if (!loc) {
      localStorage.removeItem(REGISTERED_LOCATION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(REGISTERED_LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore
  }
}

export function matchColombiaLocationFromText(
  rawDepartment?: string | null,
  rawMunicipality?: string | null
): LocationScope | null {
  const nDept = normalizeGeoText(rawDepartment);
  const nMuni = normalizeGeoText(rawMunicipality);

  if (nDept.includes('bogota') || nMuni.includes('bogota')) {
    return { country: 'Colombia', department: 'Bogotá D.C.', municipality: 'Bogotá D.C.' };
  }

  // Try matching department first
  const deptMatch = nDept
    ? COLOMBIA_DEPARTMENTS.find(
        (d) =>
          normalizeGeoText(d.departamento) === nDept ||
          normalizeGeoText(d.departamento).includes(nDept) ||
          nDept.includes(normalizeGeoText(d.departamento))
      )
    : undefined;

  if (deptMatch && nMuni) {
    const exactMuni = deptMatch.ciudades.find((c) => normalizeGeoText(c) === nMuni);
    if (exactMuni) {
      return { country: 'Colombia', department: deptMatch.departamento, municipality: exactMuni };
    }
    const partialMuni = deptMatch.ciudades.find(
      (c) => normalizeGeoText(c).includes(nMuni) || nMuni.includes(normalizeGeoText(c))
    );
    if (partialMuni) {
      return { country: 'Colombia', department: deptMatch.departamento, municipality: partialMuni };
    }
  }

  // Fallback: scan municipalities across all departments
  if (nMuni) {
    for (const d of COLOMBIA_DEPARTMENTS) {
      const exactMuni = d.ciudades.find((c) => normalizeGeoText(c) === nMuni);
      if (exactMuni) {
        return { country: 'Colombia', department: d.departamento, municipality: exactMuni };
      }
    }
  }

  if (deptMatch && deptMatch.ciudades.length > 0) {
    return { country: 'Colombia', department: deptMatch.departamento, municipality: deptMatch.ciudades[0] };
  }

  return null;
}

export async function detectColombiaLocationByGps(): Promise<{
  location: LocationScope | null;
  rawLabel?: string;
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { location: null, error: 'Tu dispositivo no permite detectar la ubicación por GPS.' };
  }

  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      });
    });

    const { latitude, longitude } = pos.coords;
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      latitude
    )}&lon=${encodeURIComponent(longitude)}&accept-language=es`;
    const res = await fetch(url);
    if (!res.ok) {
      return {
        location: null,
        error: 'GPS detectado, pero no se pudo consultar el municipio en este momento.',
      };
    }
    const data = (await res.json()) as {
      address?: {
        state?: string;
        county?: string;
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        country_code?: string;
      };
      display_name?: string;
    };

    const addr = data.address || {};
    const rawMuni = addr.city || addr.town || addr.municipality || addr.village || addr.county || '';
    const rawDept = addr.state || '';
    const matched = matchColombiaLocationFromText(rawDept, rawMuni);

    if (!matched) {
      return {
        location: null,
        rawLabel: [rawMuni, rawDept].filter(Boolean).join(', ') || data.display_name,
        error: 'No encontramos ese municipio en la lista de Colombia. Selecciónalo manualmente.',
      };
    }
    return {
      location: {
        ...matched,
        address: data.display_name?.split(',').slice(0, 2).join(', '),
      },
      rawLabel: formatLocationLabel(matched),
    };
  } catch {
    return {
      location: null,
      error: 'No se pudo obtener permiso de GPS. Activa tu ubicación o elige manualmente.',
    };
  }
}

export function postMatchesActiveLocation(
  postZone: string | null | undefined,
  postSpecs: Record<string, string> | undefined,
  activeLoc: LocationScope
): boolean {
  const specKey = postSpecs?.['Ubicación clave'];
  const activeKey = getLocationKey(activeLoc);
  if (specKey) {
    return specKey === activeKey;
  }
  const specCity = postSpecs?.['Municipio'];
  const specDept = postSpecs?.['Departamento'];
  if (specCity && specDept) {
    return isSameLocation({ department: specDept, municipality: specCity }, activeLoc);
  }
  // Legacy posts with no explicit city/dept metadata belong to La Cruz, Nariño
  if (isDefaultLaCruz(activeLoc)) {
    return true;
  }
  // For other municipalities, match only if postZone explicitly mentions the municipality name
  const nz = normalizeGeoText(postZone);
  const nm = normalizeGeoText(activeLoc.municipality);
  return Boolean(nm && nz.includes(nm));
}
