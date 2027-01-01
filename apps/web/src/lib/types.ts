export interface EmissionSlice {
  key: string;
  label: string;
  tco2e: number;
  pct: number;
  color: string;
}

export interface TrendPoint {
  date: string;
  transport: number;
  power_buildings: number;
  waste_methane: number;
  industry: number;
  open_burning: number;
  total: number;
}

export interface AirQuality {
  source: string;
  is_live: boolean;
  pm2_5: number;
  pm10: number;
  carbon_monoxide: number;
  nitrogen_dioxide: number;
  european_aqi: number;
  us_aqi: number;
}

export interface CityOverview {
  as_of_date: string;
  city: string;
  kpis: {
    daily_total_tco2e: number;
    annualized_mt_co2e: number;
    daily_waste_tpd: number;
    source_segregation_pct: number;
    landfill_diversion_pct: number;
    waste_methane_tco2e: number;
    avoided_tco2e_day: number;
    net_zero_score: number;
    open_incidents: number;
    zones_count: number;
    wards_count: number;
    facilities_count: number;
  };
  emission_mix: EmissionSlice[];
  waste_breakdown: { stream: string; tpd: number; color: string }[];
  trend_30d: TrendPoint[];
  air_quality: AirQuality;
  data_provenance: {
    emissions_and_waste: string;
    air_quality: string;
    disclaimer: string;
  };
}

export interface ZoneSummary {
  id: number;
  code: string;
  name: string;
  description: string;
  population: number;
  area_sqkm: number;
  center_lat: number;
  center_lng: number;
  polygon_geojson: { type: "Polygon"; coordinates: number[][][] };
  net_zero_score: number;
  target_net_zero_year: number;
  primary_hotspot: string;
  ward_count: number;
  emissions: {
    total?: number;
    waste_methane?: number;
    transport?: number;
    power_buildings?: number;
    industry?: number;
    open_burning?: number;
  };
  waste: {
    daily_waste_tpd?: number;
    segregation_pct?: number;
    landfilled_tpd?: number;
    avoided_tco2e?: number;
  };
}

export interface Facility {
  id: number;
  code: string;
  name: string;
  facility_type: string;
  zone_code: string;
  lat: number;
  lng: number;
  capacity_tpd: number;
  current_load_tpd: number;
  utilization_pct: number;
  status: string;
  methane_capture_pct: number;
}

export interface WasteFlowEdge {
  id: number;
  source_zone_code: string;
  source_name: string;
  source_lat: number;
  source_lng: number;
  target_name: string;
  target_type: string;
  target_lat: number;
  target_lng: number;
  waste_stream: string;
  daily_tonnes: number;
  treatment: string;
  net_tco2e: number;
}

export interface TelemetryTick {
  type: string;
  tick: number;
  timestamp: string;
  ist_hour: number;
  city_co2e_rate_t_per_hr: number;
  daily_projected_co2e_t: number;
  waste_collected_tpd: number;
  methane_flux_tco2e_hr: number;
  active_compactor_trucks: number;
  emission_mix_pct: Record<string, number>;
  hotspots: {
    name: string;
    zone_code: string;
    lat: number;
    lng: number;
    intensity: number;
    kind: string;
  }[];
  air_quality: AirQuality;
  data_source: string;
}

export interface SimulatorParams {
  source_segregation_pct: number;
  wet_to_biogas_pct: number;
  ev_metro_shift_pct: number;
  rooftop_solar_pct: number;
  route_optimization_pct: number;
  open_burn_enforcement_pct: number;
  zone_code?: string | null;
}

export interface SimulatorResult {
  scope: string;
  baseline_daily_tco2e: number;
  simulated_daily_tco2e: number;
  daily_saved_tco2e: number;
  annual_co2e_saved_kt: number;
  reduction_pct: number;
  methane_avoided_tco2e_day: number;
  landfill_diversion_pct: number;
  diesel_saved_liters_day: number;
  economic_savings_inr_cr_year: number;
  trees_equivalent: number;
  projected_net_zero_year: number;
  sector_comparison: {
    sector: string;
    label: string;
    baseline_tco2e: number;
    simulated_tco2e: number;
    delta_tco2e: number;
  }[];
  zone_impacts: {
    zone_code: string;
    zone_name: string;
    baseline_tco2e_day: number;
    simulated_tco2e_day: number;
    reduction_pct: number;
    projected_net_zero_score: number;
  }[];
  trajectory: { year: number; bau_kt_co2e: number; simulated_kt_co2e: number }[];
}

export interface TruckRoute {
  id: number;
  route_code: string;
  zone_code: string;
  depot_name: string;
  destination_facility_name: string;
  truck_count: number;
  baseline_distance_km: number;
  optimized_distance_km: number;
  distance_saved_pct: number;
  diesel_saved_liters_day: number;
  co2e_saved_kg_day: number;
  baseline_path: { name: string; lat: number; lng: number }[];
  optimized_path: { name: string; lat: number; lng: number }[];
}

export interface IncidentReport {
  id: number;
  title: string;
  category: string;
  severity: string;
  status: string;
  zone_code: string;
  location_name: string;
  lat: number;
  lng: number;
  description: string;
  estimated_waste_kg: number;
  estimated_risk_co2e_kg: number;
  reporter_name: string;
  officer_note: string;
  created_at: string;
}

export interface AnomalyItem {
  ward_name: string;
  zone_code: string;
  date: string;
  metric: string;
  value: number;
  baseline_mean: number;
  deviation_pct: number;
  z_score: number;
  severity: string;
  direction: string;
}

export interface WardItem {
  ward_number: number;
  name: string;
  zone_code: string;
  zone_name: string;
  population: number;
  lat: number;
  lng: number;
  land_use: string;
  segregation_pct: number;
  ev_share_pct: number;
  solar_coverage_pct: number;
  green_cover_pct: number;
  baseline_daily_waste_tpd: number;
  baseline_daily_co2e_t: number;
  risk_level: string;
}

export interface GeoFeatures {
  lakes: {
    name: string;
    lat: number;
    lng: number;
    area_acres: number;
    rx: number;
    ry: number;
  }[];
  corridors: {
    name: string;
    intensity: string;
    coords: [number, number][];
  }[];
}
