import {
  AlertTriangle,
  ArrowLeft,
  Cloud,
  CloudRain,
  CloudSun,
  Droplets,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { buildShareUrl } from '../../lib/share.ts';
import { ShareModalTrigger } from '../UniversalShare.tsx';

interface WeatherUpdateViewProps {
  enabled: boolean;
  onBackToStore: () => void;
}

interface OpenMeteoResponse {
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    precipitation: number;
    rain: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: number[];
    weather_code: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
}

interface GeoSearchItem {
  id: number;
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
}

function describeWeatherCode(code: number): { label: string; kind: 'sun' | 'cloud' | 'rain' } {
  if (code === 0) return { label: 'Clear Sky', kind: 'sun' };
  if (code <= 3) return { label: 'Partly Cloudy', kind: 'cloud' };
  if (code <= 48) return { label: 'Fog / Mist', kind: 'cloud' };
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: 'Rain / Showers', kind: 'rain' };
  if (code >= 95) return { label: 'Thunderstorm', kind: 'rain' };
  return { label: 'Cloudy', kind: 'cloud' };
}

function WeatherIcon({ code, className = 'w-6 h-6' }: { code: number; className?: string }) {
  const { kind } = describeWeatherCode(code);
  if (kind === 'sun') return <Sun className={className} />;
  if (kind === 'rain') return <CloudRain className={className} />;
  return <CloudSun className={className} />;
}

export function WeatherUpdateView({ enabled, onBackToStore }: WeatherUpdateViewProps) {
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [locating, setLocating] = useState(false);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [weather, setWeather] = useState<OpenMeteoResponse | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string>('');

  const [cityQuery, setCityQuery] = useState('');
  const [searchingCity, setSearchingCity] = useState(false);
  const [cityResults, setCityResults] = useState<GeoSearchItem[]>([]);

  const requestedOnceRef = useRef(false);

  const fetchLiveWeather = useCallback(async (lat: number, lng: number) => {
    setLoadingWeather(true);
    setWeatherError('');
    try {
      const res = await fetch(
        `/api/features/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
      );
      const data = (await res.json()) as {
        weather?: OpenMeteoResponse;
        fetchedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.weather) {
        throw new Error(data.error || 'Unable to load live weather forecast.');
      }
      setWeather(data.weather);
      setFetchedAt(data.fetchedAt || new Date().toISOString());
    } catch (err) {
      setWeatherError(
        err instanceof Error ? err.message : 'Unable to fetch weather forecast.'
      );
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  const detectDeviceLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPermissionDenied(true);
      setWeatherError('Geolocation is not supported in this browser. Search your city below.');
      return;
    }

    setLocating(true);
    setPermissionDenied(false);
    setWeatherError('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = `${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E`;

        try {
          const geoRes = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
          );
          if (geoRes.ok) {
            const g = (await geoRes.json()) as {
              city?: string;
              locality?: string;
              countryName?: string;
            };
            const parts = [g.locality || g.city, g.countryName].filter(Boolean);
            if (parts.length > 0) label = parts.join(', ');
          }
        } catch {
          // keep coordinate label
        }

        setCoords({ lat, lng, label });
        setLocating(false);
        fetchLiveWeather(lat, lng);
      },
      () => {
        setLocating(false);
        setPermissionDenied(true);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, [fetchLiveWeather]);

  useEffect(() => {
    if (!enabled || requestedOnceRef.current) return;
    requestedOnceRef.current = true;
    detectDeviceLocation();
  }, [enabled, detectDeviceLocation]);

  // Auto-refresh live weather every 10 minutes
  useEffect(() => {
    if (!enabled || !coords) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchLiveWeather(coords.lat, coords.lng);
      }
    }, 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [enabled, coords, fetchLiveWeather]);

  const handleCitySearch = async (e: FormEvent) => {
    e.preventDefault();
    if (cityQuery.trim().length < 2) return;
    setSearchingCity(true);
    try {
      const res = await fetch(
        `/api/features/weather/search?q=${encodeURIComponent(cityQuery.trim())}`
      );
      const data = (await res.json()) as { results?: GeoSearchItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'City lookup failed.');
      setCityResults(data.results || []);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'City lookup failed.');
    } finally {
      setSearchingCity(false);
    }
  };

  if (!enabled) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#003B24]">Weather Update</h1>
        <p className="text-sm text-[#003B24]/70">
          Weather Update is currently turned off by Admin.
        </p>
        <button
          type="button"
          onClick={onBackToStore}
          className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold cursor-pointer"
        >
          Back to Shop
        </button>
      </main>
    );
  }

  const nextRainProb = weather?.hourly?.precipitation_probability?.[0] ?? 0;

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      {/* Hero Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Cloud className="w-3.5 h-3.5 shrink-0" />
              <span>Weather Update · Live Open-Meteo Forecast</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Weather Update
            </h1>
            <p className="text-xs sm:text-sm text-white/85">
              Real-time temperature, rain probability, and 5-day forecast automatically synced to your location.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={detectDeviceLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-white cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{locating ? 'Locating...' : 'Detect My Location'}</span>
              </button>
              {coords ? (
                <button
                  type="button"
                  onClick={() => fetchLiveWeather(coords.lat, coords.lng)}
                  disabled={loadingWeather}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 border border-white/25 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
                  <span>Refresh Live</span>
                </button>
              ) : null}
              <ShareModalTrigger
                url={buildShareUrl({ view: 'weather' })}
                title={
                  coords?.label
                    ? `Weather Update (${coords.label}) — GENIE BAZAR`
                    : 'Live Weather Update — GENIE BAZAR'
                }
                text={
                  weather && coords?.label
                    ? `${coords.label}-এ এখন ${Math.round(weather.current.temperature_2m)}°C (${describeWeatherCode(weather.current.weather_code).label})। লাইভ আবহাওয়া দেখুন GENIE BAZAR ওয়েবসাইটে:`
                    : 'লাইভ আবহাওয়ার আপডেট দেখুন সরাসরি GENIE BAZAR ওয়েবসাইটে:'
                }
                label="Share"
                modalTag="আবহাওয়া আপডেট শেয়ার"
                variant="glass"
                size="sm"
                ariaLabel="Share live weather update"
              />
            </div>
          </div>

          {weather ? (
            <div className="rounded-2xl bg-white/12 backdrop-blur-sm border border-white/20 px-6 py-5 flex items-center gap-5 shrink-0">
              <WeatherIcon
                code={weather.current.weather_code}
                className="w-12 h-12 text-[#FFD43B] shrink-0"
              />
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono-num text-4xl sm:text-5xl font-bold text-[#FFD43B]">
                    {Math.round(weather.current.temperature_2m)}°C
                  </span>
                </div>
                <p className="text-sm font-semibold text-white">
                  {describeWeatherCode(weather.current.weather_code).label}
                </p>
                <p className="text-xs text-white/75 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FFD43B]" />
                  <span>{coords?.label}</span>
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Permission / City Search Panel */}
      <section className="bg-white border border-[#003B24]/15 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <form onSubmit={handleCitySearch} className="flex flex-1 max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#003B24]/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search city (e.g. Dhaka, Sylhet, London)..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#003B24]/20 text-xs sm:text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingCity}
              className="px-4 h-10 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer shrink-0"
            >
              {searchingCity ? '...' : 'Search'}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer self-start"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Shop</span>
          </button>
        </div>

        {cityResults.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {cityResults.map((c) => {
              const label = [c.name, c.admin1, c.country].filter(Boolean).join(', ');
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setPermissionDenied(false);
                    setCoords({ lat: c.latitude, lng: c.longitude, label });
                    setCityResults([]);
                    fetchLiveWeather(c.latitude, c.longitude);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
                >
                  {label}
                </button>
              );
            })}
          </div>
        ) : null}

        {permissionDenied && !weather ? (
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#003B24]">
              <p className="font-bold">Location permission is required for automatic local weather.</p>
              <p className="text-[#003B24]/75 mt-0.5">
                Allow browser location access or search for your city above to fetch genuine live forecast data.
              </p>
            </div>
          </div>
        ) : null}

        {weatherError ? (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {weatherError}
          </p>
        ) : null}
      </section>

      {loadingWeather && !weather ? (
        <div className="py-12 flex flex-col items-center justify-center text-[#003B24]">
          <Loader2 className="w-7 h-7 animate-spin text-[#008A2E] mb-2" />
          <p className="text-xs font-semibold">Fetching real-time weather data...</p>
        </div>
      ) : null}

      {weather ? (
        <>
          {/* Current Weather Metrics */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#003B24]/15 rounded-2xl p-4">
              <span className="text-xs text-[#003B24]/65">Feels Like</span>
              <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                {Math.round(weather.current.apparent_temperature)}°C
              </p>
              <span className="text-[11px] text-[#008A2E]">
                Actual: {weather.current.temperature_2m}°C
              </span>
            </div>

            <div className="bg-white border border-[#003B24]/15 rounded-2xl p-4">
              <span className="text-xs text-[#003B24]/65 flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-[#008A2E]" /> Rain Probability
              </span>
              <p className="font-mono-num text-2xl font-bold text-[#008A2E] mt-1">
                {nextRainProb}%
              </p>
              <span className="text-[11px] text-[#003B24]/60">
                Precip now: {weather.current.precipitation} mm
              </span>
            </div>

            <div className="bg-white border border-[#003B24]/15 rounded-2xl p-4">
              <span className="text-xs text-[#003B24]/65">Humidity</span>
              <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                {weather.current.relative_humidity_2m}%
              </p>
              <span className="text-[11px] text-[#003B24]/60">Relative humidity</span>
            </div>

            <div className="bg-white border border-[#003B24]/15 rounded-2xl p-4">
              <span className="text-xs text-[#003B24]/65 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5 text-[#008A2E]" /> Wind Speed
              </span>
              <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                {weather.current.wind_speed_10m} km/h
              </p>
              <span className="text-[11px] text-[#003B24]/60">
                Updated {fetchedAt ? new Date(fetchedAt).toLocaleTimeString() : 'now'}
              </span>
            </div>
          </section>

          {/* 5-Day Forecast */}
          <section className="bg-white border border-[#003B24]/15 rounded-2xl p-5 space-y-4 shadow-sm">
            <h2 className="font-display font-bold text-lg text-[#003B24]">
              5-Day Weather Forecast
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {weather.daily.time.map((dayStr, i) => {
                const code = weather.daily.weather_code[i] ?? 0;
                const rainPct = weather.daily.precipitation_probability_max[i] ?? 0;
                const maxT = Math.round(weather.daily.temperature_2m_max[i] ?? 0);
                const minT = Math.round(weather.daily.temperature_2m_min[i] ?? 0);
                return (
                  <div
                    key={dayStr}
                    className="rounded-xl bg-[#EAF7E8]/55 border border-[#003B24]/12 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs font-bold text-[#003B24]">
                        {i === 0 ? 'Today' : dayStr}
                      </span>
                      <WeatherIcon code={code} className="w-5 h-5 text-[#008A2E]" />
                    </div>
                    <p className="text-xs font-semibold text-[#003B24]/80">
                      {describeWeatherCode(code).label}
                    </p>
                    <div className="flex items-baseline justify-between pt-1 border-t border-[#003B24]/10">
                      <span className="font-mono-num text-sm font-bold text-[#003B24]">
                        {maxT}° / {minT}°C
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold text-[#008A2E]">
                        Rain {rainPct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}
