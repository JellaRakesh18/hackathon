import React, { useState } from 'react';
import { Building2, Mail, Phone, Plus, RefreshCw } from 'lucide-react';
import { SupplierAvailability, SupplyCategory } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const SUPPLY_CATEGORIES: SupplyCategory[] = [
  'Food packets',
  'Drinking water',
  'First-aid kits',
  'Medicines',
  'Blankets',
  'Clothing',
  'Rescue equipment',
];

export const SuppliersPage: React.FC = () => {
  const { state, setState, pushToast } = useApp();

  const [name, setName] = useState('');
  const [location, setLocation] = useState('Vijayawada');
  const [category, setCategory] = useState<SupplyCategory>('Drinking water');
  const [stockQuantity, setStockQuantity] = useState(2000);
  const [contactPhone, setContactPhone] = useState('+91 866 240 1100');
  const [contactEmail, setContactEmail] = useState('dispatch@partner.example.in');
  const [availability, setAvailability] = useState<SupplierAvailability>('Available');
  const [leadTimeHours, setLeadTimeHours] = useState(2);
  const [submitting, setSubmitting] = useState(false);

  if (!state) return null;

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const next = await api.addSupplier({
        name,
        location,
        products: [{ category, stockQuantity, unit: 'units' }],
        contactPhone,
        contactEmail,
        availability,
        leadTimeHours,
      });
      setState(next);
      setName('');
      pushToast({ title: 'Supplier Registered', message: `${name} added to network.`, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed to Add Supplier', message: String(err), tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAvailability = async (id: string, nextStatus: SupplierAvailability) => {
    try {
      const next = await api.updateSupplier(id, { availability: nextStatus });
      setState(next);
      pushToast({ title: 'Supplier Updated', message: `Availability set to ${nextStatus}.`, tone: 'info' });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: String(err), tone: 'error' });
    }
  };

  const handleRestockProduct = async (supplierId: string, productIndex: number, addQty: number) => {
    const sup = state.suppliers.find((s) => s.id === supplierId);
    if (!sup) return;
    const updatedProducts = sup.products.map((p, idx) =>
      idx === productIndex ? { ...p, stockQuantity: p.stockQuantity + addQty } : p
    );
    try {
      const next = await api.updateSupplier(supplierId, { products: updatedProducts });
      setState(next);
      pushToast({
        title: 'Supplier Stock Replenished',
        message: `Added +${addQty} units at ${sup.name}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Add Supplier Form */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Building2 className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">Register Regional Supplier</h2>
          </div>

          <form onSubmit={handleAddSupplier} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Supplier Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Amaravati Disaster Supply Corp"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">City / Hub</label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {['Vijayawada', 'Hyderabad', 'Chennai', 'Bengaluru', 'Anantapur', 'Guntur'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Availability</label>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value as SupplierAvailability)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  <option value="Available">Available</option>
                  <option value="Limited">Limited</option>
                  <option value="Unavailable">Unavailable</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Primary Product</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupplyCategory)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {SUPPLY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Initial Stock</label>
                <input
                  type="number"
                  min={1}
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Phone *</label>
                <input
                  type="text"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Lead Time (hrs)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={leadTimeHours}
                  onChange={(e) => setLeadTimeHours(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Registering...' : 'Add Supplier to Directory'}
            </button>
          </form>
        </div>

        {/* Supplier Directory */}
        <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4 content-start">
          {state.suppliers.map((sup) => (
            <div key={sup.id} className="glass-panel glass-panel-hover rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono-code text-[11px] text-cyan-400">{sup.id}</span>
                    <h3 className="text-base font-bold text-white">{sup.name}</h3>
                    <p className="text-xs text-slate-400">
                      {sup.location} • Avg Dispatch Lead: {sup.leadTimeHours}h
                    </p>
                  </div>
                  <StatusBadge label={sup.availability} />
                </div>

                <div className="mt-3 space-y-2">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                    Available Products & Stock
                  </span>
                  {sup.products.map((prod, idx) => (
                    <div
                      key={prod.category}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-xs"
                    >
                      <span>
                        <b className="text-slate-100">{prod.category}</b>:{' '}
                        <span className="text-cyan-300 font-semibold">
                          {prod.stockQuantity.toLocaleString()} {prod.unit}
                        </span>
                      </span>
                      <button
                        onClick={() => handleRestockProduct(sup.id, idx, 500)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/15 text-cyan-200 border border-cyan-500/30 hover:bg-cyan-500/25 text-[11px]"
                        title="Add +500 simulated stock"
                      >
                        <RefreshCw className="w-3 h-3" /> +500
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-cyan-400" /> {sup.contactPhone}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-cyan-400" /> {sup.contactEmail}
                  </div>
                </div>

                <select
                  value={sup.availability}
                  onChange={(e) => handleToggleAvailability(sup.id, e.target.value as SupplierAvailability)}
                  className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-200"
                >
                  <option value="Available">Available</option>
                  <option value="Limited">Limited</option>
                  <option value="Unavailable">Unavailable</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
