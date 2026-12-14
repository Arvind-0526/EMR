import React, { useState } from 'react';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { SmartAutocomplete } from '../autocomplete/SmartAutocomplete';
import { SearchableSelect } from '../common/SearchableSelect';
import { LAB_TESTS_CATALOG } from '../../data/labTests';
import { LabOrder, LabTestResultField } from '../../types/emr';
import {
  FlaskConical,
  CheckCircle2,
  Clock,
  Printer,
  FileSpreadsheet,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  TestTube,
} from 'lucide-react';

export const LaboratoryView: React.FC = () => {
  const {
    patients,
    updateLabOrder,
    setPrintDoc,
  } = useEMR();
  const { labTests } = useAdmin();

  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending');
  const [editingOrder, setEditingOrder] = useState<{
    patientId: string;
    order: LabOrder;
    results: LabTestResultField[];
  } | null>(null);

  // Collect all patients with lab orders
  const patientsWithLabs: { patientId: string; patientName: string; patientToken: string; order: LabOrder }[] = [];
  patients.forEach((p) => {
    p.consultation?.labOrders?.forEach((order) => {
      patientsWithLabs.push({
        patientId: p.id,
        patientName: p.name,
        patientToken: p.token,
        order,
      });
    });
  });

  const pendingLabs = patientsWithLabs.filter((item) => item.order.status !== 'Completed');
  const completedLabs = patientsWithLabs.filter((item) => item.order.status === 'Completed');
  const displayLabs = activeTab === 'pending' ? pendingLabs : completedLabs;

  const handleOpenResultsModal = (patientId: string, order: LabOrder) => {
    const managedMatch = labTests.find(
      (t) => t.name.toLowerCase() === order.testName.toLowerCase()
    );
    const catalogItem = LAB_TESTS_CATALOG.find((t) => t.name === order.testName);
    const initialResults: LabTestResultField[] =
      order.results && order.results.length > 0
        ? order.results
        : (managedMatch?.defaultParameters && managedMatch.defaultParameters.length > 0
            ? managedMatch.defaultParameters
            : catalogItem?.defaultParameters) || [
            { name: 'Result', value: 'Normal', unit: '', refRange: 'Normal', status: 'Normal' },
          ];

    setEditingOrder({
      patientId,
      order,
      results: initialResults,
    });
  };

  const handleSaveResults = () => {
    if (!editingOrder) return;
    updateLabOrder(
      editingOrder.patientId,
      editingOrder.order.id,
      'Completed',
      editingOrder.results
    );
    setEditingOrder(null);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Laboratory / Diagnostics Worklist</span>
            <span className="text-xs px-2 py-0.5 rounded font-medium bg-teal-100 text-teal-900">
              Downstream Node
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Specimen collection, hematology & biochemistry analyzers, and electronic diagnostic reporting.
          </p>
        </div>

        {/* Tab switch */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md">
          <button
            onClick={() => setActiveTab('pending')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'pending' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Active Investigations</span>
            <span className="px-1.5 py-0.2 bg-teal-100 text-teal-800 rounded-full text-[10px]">
              {pendingLabs.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('completed')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'completed' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Published Reports</span>
            <span className="px-1.5 py-0.2 bg-slate-200 text-slate-800 rounded-full text-[10px]">
              {completedLabs.length}
            </span>
          </button>
        </div>
      </div>

      {/* Lab Worklist Table */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
          {activeTab === 'pending' ? 'Orders In Progress' : 'Completed Lab Tests'} ({displayLabs.length})
        </div>

        {displayLabs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Order ID</th>
                  <th className="py-2 px-3">Patient</th>
                  <th className="py-2 px-3">Investigation Name</th>
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 px-3">Ordered By</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Laboratory Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayLabs.map(({ patientId, patientName, patientToken, order }) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                      {order.id}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{patientName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {patientToken} · {patientId}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {order.testName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{order.category}</td>
                    <td className="py-2.5 px-3 text-slate-600">{order.orderedBy}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          order.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'Sample Collected'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-1.5">
                      {order.status === 'Ordered' && (
                        <button
                          onClick={() => updateLabOrder(patientId, order.id, 'Sample Collected')}
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded"
                        >
                          Collect Sample
                        </button>
                      )}

                      {order.status !== 'Completed' && (
                        <button
                          onClick={() => handleOpenResultsModal(patientId, order)}
                          className="px-2.5 py-1 text-[11px] font-bold text-white bg-teal-600 hover:bg-teal-700 rounded shadow-xs"
                        >
                          Enter Results
                        </button>
                      )}

                      {order.status === 'Completed' && (
                        <>
                          <button
                            onClick={() => handleOpenResultsModal(patientId, order)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded"
                          >
                            View Results
                          </button>
                          <button
                            onClick={() => setPrintDoc({ type: 'labReport', patientId })}
                            className="p-1 text-slate-500 hover:text-slate-800 rounded inline-flex items-center"
                            title="Print Diagnostic Report"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-400">
            No lab orders matching current filter.
          </div>
        )}
      </div>

      {/* Enter / Edit Results Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-xl w-full p-5 border border-slate-200 max-h-[90vh] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Diagnostic Parameters: {editingOrder.order.testName}
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Order #{editingOrder.order.id} · Category: {editingOrder.order.category}
                  </div>
                </div>
                <span className="text-[10px] font-mono text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                  Analyzer Ready
                </span>
              </div>

              {/* Parameter Editor Table */}
              <div className="overflow-y-auto max-h-72 border border-slate-200 rounded">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Test Parameter</th>
                      <th className="py-2 px-3">Observed Value</th>
                      <th className="py-2 px-3">Unit</th>
                      <th className="py-2 px-3">Reference Range</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editingOrder.results.map((res, i) => (
                      <tr key={i} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3 font-semibold text-slate-800">{res.name}</td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={res.value}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditingOrder({
                                ...editingOrder,
                                results: editingOrder.results.map((r, idx) =>
                                  idx === i ? { ...r, value: val } : r
                                ),
                              });
                            }}
                            className="w-24 px-2 py-1 border border-slate-300 rounded font-mono font-bold text-slate-900 outline-none"
                          />
                        </td>
                        <td className="py-2 px-3 text-slate-500 font-mono">{res.unit}</td>
                        <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{res.refRange}</td>
                        <td className="py-2 px-3">
                          <SearchableSelect
                            value={res.status}
                            onChange={(val) => {
                              const s = val as any;
                              setEditingOrder({
                                ...editingOrder,
                                results: editingOrder.results.map((r, idx) =>
                                  idx === i ? { ...r, status: s } : r
                                ),
                              });
                            }}
                            options={[
                              { value: 'Normal', label: 'Normal' },
                              { value: 'High', label: 'High' },
                              { value: 'Low', label: 'Low' },
                              { value: 'Abnormal', label: 'Abnormal' },
                            ]}
                            placeholder="Status..."
                            className="w-28 px-1.5 py-1 border border-slate-300 rounded text-[11px] bg-white outline-none focus:border-blue-600"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveResults}
                className="px-4 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded shadow-xs flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Publish Report</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
