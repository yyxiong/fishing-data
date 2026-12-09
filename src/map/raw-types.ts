export interface BoatRampRecord {
  TPWAID: string;
  AccessType: string;
  AccessTypeDescription: string;
  Latitude: number;
  Longitude: number;
}

export interface RawBoatRamps {
  source_url: string;
  fetched_at: string;
  records: BoatRampRecord[];
}

export interface LakeCentroid {
  name: string;
  acres: number;
  lat: number;
  lon: number;
}

export interface RawLakes {
  source_url: string;
  fetched_at: string;
  lakes: LakeCentroid[];
}

export interface RawExtent {
  source_url: string;
  fetched_at: string;
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface RawHabitat {
  source_url: string;
  fetched_at: string;
  sha256: string;
  zip_file: string;
}

export interface StockingMeta {
  water_id: string;
  source_url: string;
  snapshot_url?: string;
  fetched_at: string;
  sha256?: string;
  file?: string;
  error?: string;
}
