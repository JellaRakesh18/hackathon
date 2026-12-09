import React, { useState } from 'react';
import { BarChart3, Download, FileText, Printer } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';

const PIE_COLORS = ['#06b6d4', '#3b82f6', '#f97316', '#ef4444', '#10b981', '#a855f7'];

export const AnalyticsPage: React.FC = () => {
  const { state, pushToast } = useApp();
  const [reportText, setReportText] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<'24h' | '7d' | 'all'>('all');

  if (!state) return null;

  const filteredEmergencies = state.emergencies.filter((e) => {
    const matchRegion = regionFilter === 'All' || e.location.toLowerCase() === regionFilter.toLowerCase();
    if (!matchRegion) return false;
    if (dateFilter === 'all') return true;
    const ageMs = Date.now() - new Date(e.reportedAt).getTime();
    return dateFilter === '24h' ? ageMs <= 86400000 : ageMs <= 7 * 86400000;
  });

  // 1. Emergency cases by type
  const emergencyTypeData = Array.from(
    filteredEmergencies.reduce((map, e) => {
      map.set(e.type, (map.get(e.type) || 0) + 1);
      return map;
    }, new Map<string, number>())
  ).map(([name, value]) => ({ name, value }));

  const regionalDistData = Array.from(
    filteredEmergencies.reduce((map, e) => {
      map.set(e.location, (map.get(e.location) || 0) + 1);
      return map;
    }, new Map<string, number>())
  ).map(([city, incidents]) => ({ city, incidents }));

  const totalCampCap = (state.facilities || [])
    .filter((f) => f.kind === 'Shelter')
    .reduce((sum, f) => sum + f.capacity, 0);
  const totalCampOcc = (state.facilities || [])
    .filter((f) => f.kind === 'Shelter')
    .reduce((sum, f) => sum + f.occupied, 0);

  // 2. Supplies distributed
  const distributedMap = new Map<string, number>();
  state.deliveries.forEach((del) => {
    del.items.forEach((item) => {
      distributedMap.set(item.item, (distributedMap.get(item.item) || 0) + item.quantity);
    });
  });
  const suppliesDistributedData = Array.from(distributedMap.entries()).map(([category, units]) => ({
    category: category.replace(' packets', '').replace(' equipment', ''),
    units,
  }));

  // 3. Delivery success rate (exact stored counts)
  const filteredDeliveries = state.deliveries.filter(
    (d) =>
      regionFilter === 'All' ||
      d.destinationName.toLowerCase().includes(regionFilter.toLowerCase()) ||
      d.originName.toLowerCase().includes(regionFilter.toLowerCase())
  );
  const delivered = filteredDeliveries.filter((d) => d.status === 'Delivered').length;
  const inTransit = filteredDeliveries.filter((d) => d.status === 'In Transit' || d.status === 'Dispatched').length;
  const delayed = filteredDeliveries.filter((d) => d.status === 'Delayed').length;
  const deliveryRateData = [
    { name: 'Delivered', value: delivered },
    { name: 'In Transit', value: inTransit },
    { name: 'Delayed', value: delayed },
  ].filter((d) => d.value > 0);
  const successRatePct =
    filteredDeliveries.length > 0 ? Math.round((delivered / filteredDeliveries.length) * 100) : 0;

  // Incident Status Distribution (stored records)
  const statusDistData = (['Active', 'Responding', 'Contained', 'Resolved'] as const).map((status) => ({
    status,
    count: filteredEmergencies.filter((e) => e.status === status).length,
  }));

  // AI Agent Execution Statistics (derived from live stored agent states + timeline)
  const agentStatsData = state.agents.map((a) => ({
    agent: a.name.replace(' Agent', ''),
    events: state.agentTimeline.filter((t) => t.agentId === a.id).length,
    confidence: a.confidenceScore,
  }));

  // 4. Vehicle utilization
  const vehicleUtilData = [
    { status: 'Delivering', count: state.vehicles.filter((v) => v.status === 'Delivering').length },
    { status: 'Assigned', count: state.vehicles.filter((v) => v.status === 'Assigned').length },
    { status: 'Available', count: state.vehicles.filter((v) => v.status === 'Available').length },
    { status: 'Maintenance', count: state.vehicles.filter((v) => v.status === 'Maintenance').length },
  ];

  // 5. Simulated Historical Benchmark + Current ETA
  const avgActiveEta =
    filteredDeliveries.length > 0
      ? Math.round(filteredDeliveries.reduce((sum, d) => sum + d.etaMinutes, 0) / filteredDeliveries.length)
      : 32;
  const responseTimeData = [
    { window: '06:00 (Demo)', avgMinutes: 44 },
    { window: '08:00 (Demo)', avgMinutes: 39 },
    { window: '10:00 (Demo)', avgMinutes: 31 },
    { window: '12:00 (Demo)', avgMinutes: 28 },
    { window: '14:00 (Demo)', avgMinutes: 24 },
    { window: 'Stored Avg ETA', avgMinutes: avgActiveEta },
  ];

  // 6. Resource availability
  const resourceAvailData = Array.from(
    state.inventory.reduce((map, i) => {
      map.set(i.category, (map.get(i.category) || 0) + i.quantity);
      return map;
    }, new Map<string, number>())
  ).map(([name, stock]) => ({
    name: name.replace(' packets', '').replace(' equipment', ''),
    stock,
  }));

  const generateReport = () => {
    const totalStock = state.inventory.reduce((s, i) => s + i.quantity, 0);
    const totalAffected = state.emergencies.reduce((s, e) => s + e.peopleAffected, 0);
    const lines = [
      'RESCUENET AI — SIMULATED OPERATIONS SUMMARY REPORT',
      `Generated: ${new Date().toLocaleString()}`,
      'Notice: All metrics represent fictional demonstration / simulated data.',
      '------------------------------------------------------------',
      `Active/Tracked Emergencies: ${state.emergencies.length} (${totalAffected.toLocaleString()} people affected)`,
      `Total Warehouse Stock Available: ${totalStock.toLocaleString()} units across ${state.inventory.length} SKUs`,
      `Low/Critical SKUs: ${state.inventory.filter((i) => i.status !== 'Optimal').map((i) => i.name).join(', ') || 'None'}`,
      `Fleet Status: ${state.vehicles.filter((v) => v.status === 'Delivering').length} delivering, ${state.vehicles.filter((v) => v.status === 'Available').length} standby`,
      `Deliveries: ${state.deliveries.length} total (${delivered} completed, ${successRatePct}% completion rate)`,
      `Pending Relief Requests: ${state.reliefRequests.filter((r) => r.status === 'Pending').length}`,
      '------------------------------------------------------------',
      'LATEST AI SWARM ACTIONS:',
      ...state.agentTimeline.slice(0, 5).map((t) => `- [${t.agentName}] ${t.message}`),
    ];
    setReportText(lines.join('\n'));
    pushToast({
      title: 'Operations Report Generated',
      message: 'Summary ready to review or download.',
      tone: 'success',
    });
  };

  const downloadReport = () => {
    if (!reportText) return;
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rescuenet-ops-report-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const header = ['ID', 'Title', 'Type', 'Location', 'Severity', 'Status', 'PeopleAffected', 'ReportedAt'];
    const rows = filteredEmergencies.map((e) => [
      e.id,
      `"${e.title.replace(/"/g, '""')}"`,
      e.type,
      e.location,
      e.severity,
      e.status,
      String(e.peopleAffected),
      e.reportedAt,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rescuenet-incidents-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'CSV Exported', message: `Exported ${filteredEmergencies.length} incident rows.`, tone: 'success' });
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const tooltipStyle = {
    backgroundColor: '#0f172a',
    borderColor: 'rgba(56,189,248,0.35)',
    borderRadius: '10px',
    color: '#f8fafc',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            Analytics & Operational Reports
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Simulated logistics KPIs across regional Indian emergency corridors
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="All">All Regions</option>
            {['Vijayawada', 'Hyderabad', 'Chennai', 'Bengaluru', 'Anantapur'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as '24h' | '7d' | 'all')}
            className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Dates</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
          </select>
          <StatusBadge label="Simulated Analytics" tone="medium" />
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-700 transition"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            <Printer className="w-3.5 h-3.5" /> PDF / Print
          </button>
          <button
            onClick={generateReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 transition"
          >
            <FileText className="w-4 h-4" />
            Generate Report
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-3 text-xs">
        <div className="glass-panel rounded-xl p-3">
          <span className="text-slate-400">Filtered Emergencies</span>
          <div className="text-lg font-bold text-white mt-0.5">{filteredEmergencies.length}</div>
        </div>
        <div className="glass-panel rounded-xl p-3">
          <span className="text-slate-400">Open / Resolved Incidents</span>
          <div className="text-lg font-bold text-orange-300 mt-0.5">
            {filteredEmergencies.filter((e) => e.status !== 'Resolved').length} /{' '}
            <span className="text-emerald-400">{filteredEmergencies.filter((e) => e.status === 'Resolved').length}</span>
          </div>
        </div>
        <div className="glass-panel rounded-xl p-3">
          <span className="text-slate-400">Active Missions</span>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">
            {state.deliveries.filter((d) => d.status !== 'Delivered').length}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-3">
          <span className="text-slate-400">Relief Camp Occupancy</span>
          <div className="text-lg font-bold text-purple-300 mt-0.5">
            {totalCampOcc} / {totalCampCap || 1400}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-3">
          <span className="text-slate-400">Regional Hubs Active</span>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{regionalDistData.length}</div>
        </div>
      </div>

      {reportText && (
        <div className="glass-panel rounded-2xl p-5 border-cyan-500/35">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-cyan-300">Generated Emergency Operations Summary</h3>
            <button
              onClick={downloadReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/30"
            >
              <Download className="w-3.5 h-3.5" /> Download .TXT
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 text-xs text-slate-200 font-mono-code whitespace-pre-wrap overflow-x-auto">
            {reportText}
          </pre>
        </div>
      )}

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Emergency Cases by Type */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">1. Emergency Cases by Type</h3>
          <p className="text-xs text-slate-400 mb-3">Distribution across active & contained incidents</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={emergencyTypeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {emergencyTypeData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Supplies Distributed */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">2. Supplies Distributed / Dispatched</h3>
          <p className="text-xs text-slate-400 mb-3">Units allocated across active & completed orders</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={suppliesDistributedData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="units" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Delivery Success Rate */}
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-white">3. Delivery Success Rate</h3>
              <p className="text-xs text-slate-400">Current completion ratio: {successRatePct}%</p>
            </div>
            <StatusBadge label={`${successRatePct}% Completed`} tone="success" />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={deliveryRateData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} label>
                  <Cell fill="#10b981" />
                  <Cell fill="#06b6d4" />
                  <Cell fill="#f97316" />
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Vehicle Utilisation */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">4. Vehicle Utilisation</h3>
          <p className="text-xs text-slate-400 mb-3">Fleet allocation by operational state</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vehicleUtilData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="status" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Emergency Response Time */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">5. Simulated Emergency Response Time (Mins)</h3>
          <p className="text-xs text-slate-400 mb-3">Swarm coordination latency improvement trend</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={responseTimeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="window" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="avgMinutes" stroke="#22d3ee" fill="rgba(34,211,238,0.22)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Resource Availability */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">6. Resource Availability</h3>
          <p className="text-xs text-slate-400 mb-3">Current warehouse inventory across categories</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resourceAvailData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="stock" fill="#06b6d4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 7. Incident Status Distribution */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">7. Incident Status Distribution</h3>
          <p className="text-xs text-slate-400 mb-3">Open vs Responding vs Contained vs Resolved incidents</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusDistData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="status" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#f97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 8. AI Agent Execution Statistics */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-1">8. AI Agent Execution Statistics</h3>
          <p className="text-xs text-slate-400 mb-3">Recorded timeline actions &amp; confidence across all 7 swarm agents</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agentStatsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="agent" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="events" name="Recorded Executions" fill="#a855f7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
