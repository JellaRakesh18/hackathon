import React, { useEffect, useState } from 'react';
import { AlertTriangle, CloudRain, RefreshCw, ShieldAlert, TrendingUp, Wind } from 'lucide-react';
import { LiveWeatherTelemetry } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export const WeatherRiskPage: React.FC = () => {
  const { state } = useApp();
  const [liveWeather, setLiveWeather] = useState<LiveWeatherTelemetry[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchWeather = async () => {
    setLoading(true);
    try {
      const res = await api.getLiveWeather();
      setLiveWeather(res.reports);
      setFetchedAt(res.fetchedAt);
    } catch {
      // Keep fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
  }, []);

  if (!state) return null;

  // Regional Risk Assessment computed from weather + historical incident load
  const regionalRisks = ['Vijayawada', 'Chennai', 'Hyderabad', 'Anantapur', 'Bengaluru'].map((city) => {
    const live = liveWeather.find((w) => w.city === city);
    const incidents = state.emergencies.filter((e) => e.location.toLowerCase() === city.toLowerCase());
    const sim = state.weatherReports.find((w) => w.city === city);

    const rainScore = (live?.past48hRainMm ?? 0) * 0.8 + (sim?.rainfallMmHr ?? 0) * 0.9;
    const incidentScore = incidents.length * 22 + incidents.filter((e) => e.severity === 'Critical').length * 25;
    const riskIndex = Math.min(96, Math.round(rainScore * 0.45 + incidentScore * 0.75 + 15));

    const category =
      riskIndex >= 70 ? 'Critical' : riskIndex >= 50 ? 'High' : riskIndex >= 30 ? 'Medium' : 'Low';
    const hazardType =
      city === 'Chennai'
        ? 'Coastal Cyclone & Surge'
        : city === 'Vijayawada'
        ? 'Riverine Flood Risk'
        : city === 'Anantapur'
        ? 'Heatwave & Water Stress'
        : 'Urban Drainage / Logistics Risk';

    return {
      city,
      riskIndex,
      category,
      hazardType,
      affectedAreas:
        city === 'Vijayawada'
          ? 'Bhavanipuram, Ajit Singh Nagar, Prakasam Barrage'
          : city === 'Chennai'
          ? 'Kasimedu, Ennore, North Coastal Wards'
          : city === 'Anantapur'
          ? 'Dharmavaram, Peripheral Rural Mandals'
          : `${city} Metro & Supply Corridors`,
      supportingData: `${incidents.length} historical/active incident(s), 48h live precip ${live?.past48hRainMm ?? 0} mm`,
      missingData: live?.isLiveVerified
        ? 'Missing: live CWC river-gauge & real-time road sensor telemetry (using simulated hydrological baseline).'
        : 'Missing: live Open-Meteo telemetry unavailable right now + live hydrological gauge feed.',
      confidence: live?.isLiveVerified ? '78% (Live Weather + Sim History)' : '62% (Simulated Only)',
    };
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <CloudRain className="w-5 h-5 text-cyan-400" />
            Weather Monitoring & AI Disaster Risk Analysis
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Combines verified Open-Meteo telemetry with simulated river/cyclone advisories
            {fetchedAt ? ` • Last synced ${new Date(fetchedAt).toLocaleTimeString()}` : ''}
          </p>
        </div>

        <button
          onClick={fetchWeather}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-500/35 hover:bg-cyan-500/30 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Live Weather
        </button>
      </div>

      {/* Live Weather Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {liveWeather.map((w) => (
          <div key={w.city} className="glass-panel rounded-2xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-white">{w.city}</h3>
              <StatusBadge
                label={w.isLiveVerified ? 'Verified Live' : 'Simulated'}
                tone={w.isLiveVerified ? 'success' : 'medium'}
              />
            </div>
            <div className="text-2xl font-bold text-cyan-300">{w.temperatureC}°C</div>
            <p className="text-slate-200 font-medium">{w.conditionLabel}</p>
            <div className="space-y-1 text-[11px] text-slate-400">
              <div>Current Precip: <b className="text-slate-200">{w.precipitationMm} mm</b></div>
              <div>48h Historical Rain: <b className="text-slate-200">{w.past48hRainMm} mm</b></div>
              <div className="flex items-center gap-1">
                <Wind className="w-3 h-3" /> Wind: <b className="text-slate-200">{w.windSpeedKmh} km/h</b> • Elev {w.elevationM}m
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-[10px] text-amber-200/90">
              {w.waterLevelStatus}
            </div>
            <div className="text-[10px] text-slate-500">Source: {w.dataSource}</div>
          </div>
        ))}
      </div>

      {/* AI Risk Assessment */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-orange-400" />
            <h3 className="text-base font-bold text-white">AI Regional Disaster Risk Assessment</h3>
          </div>
          <StatusBadge label="Estimated Risk Model (Not Certain Prediction)" tone="medium" />
        </div>

        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Risk scores are probabilistic decision-support estimates derived from Open-Meteo rainfall history and regional incident counts. They do not predict disasters with certainty.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {regionalRisks.map((r) => (
            <div key={r.city} className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-cyan-400" />
                  <span className="text-sm font-bold text-white">{r.city}</span>
                </div>
                <StatusBadge label={`${r.category} (${r.riskIndex}/100)`} />
              </div>
              <div className="text-cyan-300 font-medium">{r.hazardType}</div>
              <div className="text-slate-300">Potentially Affected: {r.affectedAreas}</div>
              <div className="text-slate-400">Supporting Data: {r.supportingData}</div>
              <div className="text-[11px] text-amber-300/90 bg-amber-500/10 px-2.5 py-1.5 rounded-lg border border-amber-500/20">
                <b>Uncertainty / Missing Data:</b> {r.missingData}
              </div>
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-800">
                Confidence: {r.confidence}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
