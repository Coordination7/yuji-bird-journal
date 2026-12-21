import type { BirdSpecies } from '../data/species';

export interface PhotoMeta {
  camera?: string;
  lens?: string;
  focalLength?: string;
  focalLength35?: string;
  aperture?: string;
  shutter?: string;
  iso?: number;
  exposureCompensation?: string;
  exposureProgram?: string;
  meteringMode?: string;
  whiteBalance?: string;
  colorSpace?: string;
  focusMode?: string;
  software?: string;
  pixelWidth?: number;
  pixelHeight?: number;
  fileSize?: number;
}

export interface SightingLocation {
  province: string;
  city: string;
  site: string;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  sensitive?: boolean;
}

export interface PhotoImage {
  small: string;
  large: string;
  width: number;
  height: number;
}

export interface SightingRecord {
  id: string;
  catalogNo: string;
  speciesId: string;
  title: string;
  note: string;
  /** Local date-time string: YYYY-MM-DDTHH:mm */
  date: string;
  location: SightingLocation;
  exif: PhotoMeta;
  tags: string[];
  image: PhotoImage;
  isSample?: boolean;
  featured?: boolean;
  cropPosition?: string;
  createdAt: number;
}

export interface PhotoUrls {
  full: string;
  thumb: string;
  srcSet?: string;
}

export function getPhotoUrls(sighting: SightingRecord): PhotoUrls {
  return {
    full: sighting.image.large,
    thumb: sighting.image.small,
    srcSet: sighting.isSample
      ? `${sighting.image.small} 640w, ${sighting.image.large} 1280w`
      : undefined,
  };
}

export interface SpeciesWithSightings extends BirdSpecies {
  sightings: SightingRecord[];
}

export interface HomeSettings {
  heroRecordId: string | null;
  title: string;
  subtitle: string;
}

export type ToastKind = 'success' | 'info' | 'error';

export interface PendingPhoto {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
  mime: string;
  originalName: string;
  bytes: number;
  /** Object URL for the form preview only. */
  previewUrl: string;
}

export interface SightingDraft {
  speciesId: string;
  newSpecies?: BirdSpecies;
  title: string;
  note: string;
  date: string;
  location: SightingLocation;
  exif: PhotoMeta;
  tags: string[];
  photo?: PendingPhoto;
}
