import React, { useEffect, useState } from 'react';
import { FlaskConical, Pause, Play, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';

type ScenarioKind =
  | 'Flood'
  | 'Cyclone'
  | 'Heavy Rainfall'
  | 'Supply Shortage'
  | 'Multiple Simultaneous Emergencies';

interface SimRunResult {
  id: string;
  scenario: ScenarioKind;
  region: string;
  emergenciesCount: number;
  vehiclesAssigned: number;
  supplyCoveragePct: number;
  estimatedShortage: string;
  recommendedRoute: string;
}

export const SimulationPage: React.FC = () => {
  const { state } = useApp();

  const [scenario, setScenario] = useState<ScenarioKind>('Flood');
  const [region, setRegion] = useState('Vijayawada');
  const [emergenciesCount, setEmergenciesCount] = useState(3);
  const [availableVehicles, setAvailableVehicles] = useState(4);
  const [supplyFactorPct, setSupplyFactorPct] = useState(80);
  const [campCapacity, setCampCapacity] = useState(1200);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [savedScenarios, setSavedScenarios] = useState<SimRunResult[]>([]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setRunning(false);
          return 100;
        }
        return prev + 10;
      });
    }, 450);
    return () => clearInterval(timer);
  }, [running]);

  if (!state) return null;

  const peopleSimulated = emergenciesCount * (scenario === 'Multiple Simultaneous Emergencies' ? 420 : 280);
  const waterNeeded = peopleSimulated * 4;
  const foodNeeded = peopleSimulated * 2;
  const availableWater = Math.round(6500 * (supplyFactorPct / 100));
  const waterShortage = Math.max(0, waterNeeded - availableWater);
  const coveragePct = Math.min(100, Math.round((availableWater / Math.max(1, waterNeeded)) * 100));

  const currentRun: SimRunResult = {
    id: `SIM-${scenario.slice(0, 3).toUpperCase()}-${emergenciesCount}`,
    scenario,
    region,
    emergenciesCount,
    vehiclesAssigned: Math.min(availableVehicles, emergenciesCount * 2),
    supplyCoveragePct: coveragePct,
    estimatedShortage: waterShortage > 0 ? `${waterShortage.toLocaleString()} water bottles` : 'None',
    recommendedRoute:
      scenario === 'Flood' || scenario === 'Cyclone'
        ? `Elevated NH Bypass -> ${region} Peripheral Hub (Simulated)`
        : `Direct Primary Corridor -> ${region} (Simulated)`,
  };

  const handleSaveComparison = () => {
    setSavedScenarios((prev) => [
      { ...currentRun, id: `CMP-${prev.length + 1}` },
      ...prev.slice(0, 4),
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 border-purple-500/30 bg-purple-950/15 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-purple-400" />
            Isolated Disaster Simulation Sandbox
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            SIMULATION ONLY: Runs strictly in an isolated sandbox and never alters real emergency records or live fleet assignments.
          </p>
        </div>
        <StatusBadge label="Isolated Sandbox (No Live Mutation)" tone="info" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 space-y-4 text-xs">
          <h3 className="text-base font-bold text-white">Configure Simulation Parameters</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Disaster Scenario</label>
              <select
                value={scenario}
                onChange={(e) => setScenario(e.target.value as ScenarioKind)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
              >
                <option>Flood</option>
                <option>Cyclone</option>
                <option>Heavy Rainfall</option>
                <option>Supply Shortage</option>
                <option>Multiple Simultaneous Emergencies</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Affected Region</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
              >
                {['Vijayawada', 'Chennai', 'Hyderabad', 'Anantapur', 'Bengaluru'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Simulated Incidents: {emergenciesCount}</label>
              <input
                type="range"
                min={1}
                max={8}
                value={emergenciesCount}
                onChange={(e) => setEmergenciesCount(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Available Vehicles: {availableVehicles}</label>
              <input
                type="range"
                min={1}
                max={12}
                value={availableVehicles}
                onChange={(e) => setAvailableVehicles(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Supply Availability: {supplyFactorPct}%</label>
              <input
                type="range"
                min={20}
                max={150}
                value={supplyFactorPct}
                onChange={(e) => setSupplyFactorPct(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Camp Capacity: {campCapacity}</label>
              <input
                type="number"
                min={100}
                step={100}
                value={campCapacity}
                onChange={(e) => setCampCapacity(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              onClick={() => {
                if (progress >= 100) setProgress(0);
                setRunning(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold hover:brightness-110"
            >
              <Play className="w-3.5 h-3.5" /> Start Simulation
            </button>
            <button
              onClick={() => setRunning(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 text-amber-300 border border-slate-700"
            >
              <Pause className="w-3.5 h-3.5" /> Pause
            </button>
            <button
              onClick={() => {
                setRunning(false);
                setProgress(0);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              onClick={handleSaveComparison}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/20 text-cyan-200 border border-cyan-500/35"
            >
              Compare Scenario
            </button>
          </div>
        </div>

        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white">Simulated Impact & Logistics Output</h3>
            <span className="font-mono-code text-cyan-300">Progress: {progress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
              <span className="text-slate-400 block">Simulated Affected</span>
              <span className="text-lg font-bold text-orange-300">{peopleSimulated.toLocaleString()}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
              <span className="text-slate-400 block">Food / Water Req</span>
              <span className="text-sm font-bold text-white">{foodNeeded} / {waterNeeded}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
              <span className="text-slate-400 block">Vehicles Deployed</span>
              <span className="text-lg font-bold text-cyan-300">{currentRun.vehiclesAssigned}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
              <span className="text-slate-400 block">Camp Load</span>
              <span className={`text-lg font-bold ${peopleSimulated > campCapacity ? 'text-red-400' : 'text-emerald-300'}`}>
                {Math.round((peopleSimulated / Math.max(1, campCapacity)) * 100)}%
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1.5">
            <div><b className="text-cyan-300">Route Recommendation:</b> {currentRun.recommendedRoute}</div>
            <div><b className="text-orange-300">Estimated Shortage:</b> {currentRun.estimatedShortage}</div>
            <div><b className="text-emerald-300">Supply Coverage:</b> {currentRun.supplyCoveragePct}%</div>
          </div>

          {savedScenarios.length > 0 && (
            <div>
              <h4 className="font-bold text-white mb-2">Scenario Comparison Matrix</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1.5 pr-2">Scenario</th>
                      <th className="py-1.5 px-2">Region</th>
                      <th className="py-1.5 px-2">Incidents</th>
                      <th className="py-1.5 px-2">Coverage</th>
                      <th className="py-1.5 pl-2">Shortage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {savedScenarios.map((s) => (
                      <tr key={s.id}>
                        <td className="py-1.5 pr-2 text-white">{s.scenario}</td>
                        <td className="py-1.5 px-2 text-cyan-300">{s.region}</td>
                        <td className="py-1.5 px-2">{s.emergenciesCount}</td>
                        <td className="py-1.5 px-2">{s.supplyCoveragePct}%</td>
                        <td className="py-1.5 pl-2 text-orange-300">{s.estimatedShortage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
