import React, { useState } from 'react';
import { AlertTriangle, Boxes, Plus, Search, Trash2 } from 'lucide-react';
import { SupplyCategory } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const CATEGORIES: Array<'All' | SupplyCategory> = [
  'All',
  'Food packets',
  'Drinking water',
  'First-aid kits',
  'Medicines',
  'Blankets',
  'Clothing',
  'Rescue equipment',
];

export const InventoryPage: React.FC = () => {
  const { state, setState, pushToast } = useApp();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | SupplyCategory>('All');
  const [editingQty, setEditingQty] = useState<Record<string, number>>({});

  // Add supply form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SupplyCategory>('Food packets');
  const [quantity, setQuantity] = useState(500);
  const [unit, setUnit] = useState('packets');
  const [minThreshold, setMinThreshold] = useState(200);
  const [supplierId, setSupplierId] = useState('SUP-01');
  const [warehouseLocation, setWarehouseLocation] = useState('Hyderabad Central Warehouse');
  const [adding, setAdding] = useState(false);

  if (!state) return null;

  const lowStockItems = state.inventory.filter((i) => i.status !== 'Optimal');

  const filtered = state.inventory.filter((item) => {
    const matchesCat = categoryFilter === 'All' || item.category === categoryFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.supplierName.toLowerCase().includes(q) ||
      item.warehouseLocation.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleAddSupply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast({ title: 'Validation Error', message: 'Product name is required.', tone: 'warning' });
      return;
    }
    setAdding(true);
    try {
      const next = await api.addInventory({
        name,
        category,
        quantity,
        unit,
        minThreshold,
        supplierId,
        warehouseLocation,
      });
      setState(next);
      setName('');
      pushToast({ title: 'Supply Added', message: `${name} added to inventory.`, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Add Failed', message: String(err), tone: 'error' });
    } finally {
      setAdding(false);
    }
  };

  const handleSaveStock = async (id: string, currentQty: number) => {
    const nextQty = editingQty[id] ?? currentQty;
    try {
      const next = await api.updateInventoryStock(id, nextQty);
      setState(next);
      pushToast({ title: 'Stock Updated', message: `Inventory ${id} updated to ${nextQty}.`, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: String(err), tone: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const next = await api.deleteInventory(id);
      setState(next);
      pushToast({ title: 'Item Removed', message: `Deleted inventory SKU ${id}.`, tone: 'info' });
    } catch (err) {
      pushToast({ title: 'Delete Failed', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Low Stock Banner */}
      {lowStockItems.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 border-orange-500/40 bg-gradient-to-r from-orange-950/30 to-red-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-orange-200">
                Low-Stock & Critical Shortage Alerts ({lowStockItems.length} SKUs)
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {lowStockItems.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(' • ')}
              </p>
            </div>
          </div>
          <StatusBadge label="Replenishment Advised" tone="high" />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Add Supply Form */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Boxes className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">Add Relief Supply</h2>
          </div>

          <form onSubmit={handleAddSupply} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Oral Rehydration Salts Box"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupplyCategory)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Unit</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Quantity</label>
                <input
                  type="number"
                  min={0}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Alert Threshold</label>
                <input
                  type="number"
                  min={1}
                  value={minThreshold}
                  onChange={(e) => setMinThreshold(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {state.suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} ({sup.location})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Warehouse Location</label>
              <input
                type="text"
                required
                value={warehouseLocation}
                onChange={(e) => setWarehouseLocation(e.target.value)}
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={adding}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {adding ? 'Adding...' : 'Add to Warehouse Inventory'}
            </button>
          </form>
        </div>

        {/* Inventory Table & Filters */}
        <div className="xl:col-span-8 glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h3 className="text-base font-bold text-white">
              Supply Inventory ({filtered.length} SKUs)
            </h3>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product, hub, supplier..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-4">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                  categoryFilter === cat
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                    : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3">Product & Expiry</th>
                  <th className="py-2.5 px-2">Warehouse & Supplier</th>
                  <th className="py-2.5 px-2">Available / Allocated</th>
                  <th className="py-2.5 px-2">Required / Restock</th>
                  <th className="py-2.5 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((item) => {
                  const val = editingQty[item.id] ?? item.quantity;
                  const reqQty = item.requiredQuantity ?? item.minThreshold * 2;
                  const allocQty = item.allocatedQuantity ?? 0;
                  return (
                    <tr key={item.id} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-[11px] text-cyan-400">
                          {item.category}
                          {item.expiryDate ? ` • Exp: ${item.expiryDate}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <div className="text-slate-200">{item.warehouseLocation}</div>
                        <div className="text-[11px] text-slate-400">{item.supplierName}</div>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={val}
                            onChange={(e) =>
                              setEditingQty((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                            }
                            className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                          />
                          <span className="text-slate-400">{item.unit}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Allocated: {allocQty} • Remaining: {Math.max(0, item.quantity - allocQty)}
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <div className="text-[11px] text-slate-300 mb-1">Req: {reqQty.toLocaleString()}</div>
                        <StatusBadge label={item.status} />
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleSaveStock(item.id, item.quantity)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-500/30 hover:bg-cyan-500/30 text-[11px] font-medium"
                          >
                            Update
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                            title="Delete item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Distribution History & Restock Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-3">Supply Distribution History</h3>
          <div className="space-y-2.5 text-xs">
            {(state.distributionHistory || []).map((entry) => (
              <div key={entry.id} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-white">{entry.itemName} ({entry.quantity.toLocaleString()})</div>
                  <div className="text-slate-400 mt-0.5">
                    {entry.fromWarehouse} &rarr; {entry.toDestination} • {entry.vehicleCode}
                  </div>
                </div>
                <span className="text-[10px] text-slate-500">
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-3">AI Resource Allocation & Restock Advice</h3>
          <div className="space-y-2.5 text-xs">
            {lowStockItems.length === 0 ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200">
                All regional depots currently hold stock above minimum emergency thresholds.
              </div>
            ) : (
              lowStockItems.map((i) => (
                <div key={i.id} className="p-3 rounded-xl bg-slate-900/75 border border-orange-500/30">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-orange-200">{i.name}</span>
                    <StatusBadge label={i.status} />
                  </div>
                  <p className="text-slate-300 mt-1">
                    Recommended restock: +{Math.max(100, i.minThreshold * 2 - i.quantity)} {i.unit} to {i.warehouseLocation} from {i.supplierName}.
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
