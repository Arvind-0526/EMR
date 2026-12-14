import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  FlaskConical,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import { ManagedLabTest } from '../../types/admin';
import { LAB_TEST_CATEGORIES } from '../../data/labTests';
import { SearchableSelect } from '../common/SearchableSelect';

const SAMPLE_TYPE_SUGGESTIONS: string[] = [
  'Blood (Whole Blood - EDTA)',
  'Blood (Serum)',
  'Blood (Fluoride Plasma)',
  'Blood (Sodium Citrate)',
  'Urine',
  'Swab',
  'N/A',
];

export const LabTestsCatalogueView: React.FC = () => {
  const {
    labTests,
    settings,
    addLabTest,
    updateLabTest,
    deleteLabTest,
    toggleLabTestStatus,
    seedDefaultLabTestsForHospital,
  } = useAdmin();
  const { currentUser } = useAuth();

  const lockedCurrencyCode = settings.currencyCode || 'INR';
  const lockedCurrencySymbol = settings.currencySymbol || '₹';

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<ManagedLabTest | null>(null);
  const [testCode, setTestCode] = useState('');
  const [testName, setTestName] = useState('');
  const [category, setCategory] = useState<string>('Blood');
  const [sampleType, setSampleType] = useState<string>('Blood (Serum)');
  const [price, setPrice] = useState<string>('350');
  const [turnaroundTime, setTurnaroundTime] = useState<string>('2 hours');
  const [description, setDescription] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<ManagedLabTest | null>(null);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(LAB_TEST_CATEGORIES);
    labTests.forEach((lt) => {
      if (lt.category?.trim()) set.add(lt.category.trim());
    });
    return Array.from(set);
  }, [labTests]);

  const filteredTests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return labTests.filter((lt) => {
      const matchesSearch =
        !q ||
        lt.name.toLowerCase().includes(q) ||
        lt.testCode.toLowerCase().includes(q) ||
        lt.category.toLowerCase().includes(q) ||
        lt.sampleType.toLowerCase().includes(q) ||
        (lt.description || '').toLowerCase().includes(q);

      const matchesCategory =
        selectedCategory === 'ALL' || lt.category === selectedCategory;

      const matchesStatus =
        selectedStatus === 'ALL' ||
        (selectedStatus === 'ACTIVE' && lt.isActive) ||
        (selectedStatus === 'INACTIVE' && !lt.isActive);

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [labTests, searchTerm, selectedCategory, selectedStatus]);

  const activeCount = useMemo(
    () => labTests.filter((lt) => lt.isActive).length,
    [labTests]
  );
  const inactiveCount = labTests.length - activeCount;

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleOpenAdd = () => {
    setEditingTest(null);
    setTestCode(`LAB-${String(labTests.length + 1).padStart(3, '0')}`);
    setTestName('');
    setCategory('Blood');
    setSampleType('Blood (Serum)');
    setPrice('350');
    setTurnaroundTime('2 hours');
    setDescription('');
    setIsActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (lt: ManagedLabTest) => {
    setEditingTest(lt);
    setTestCode(lt.testCode);
    setTestName(lt.name);
    setCategory(lt.category);
    setSampleType(lt.sampleType);
    setPrice(String(lt.price));
    setTurnaroundTime(lt.turnaroundTime || '2 hours');
    setDescription(lt.description || '');
    setIsActive(lt.isActive);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = testName.trim();
    const numericPrice = Number(price);
    if (!cleanName) {
      setFormError('Test Name is required.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setFormError('Enter a valid non-negative price.');
      return;
    }

    const duplicate = labTests.find(
      (lt) =>
        lt.id !== editingTest?.id &&
        lt.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setFormError(`"${cleanName}" already exists in the Lab Tests catalogue.`);
      return;
    }

    if (editingTest) {
      updateLabTest(editingTest.id, {
        testCode: testCode.trim() || editingTest.testCode,
        name: cleanName,
        category: category.trim() || 'Blood',
        sampleType: sampleType.trim() || 'N/A',
        price: numericPrice,
        turnaroundTime: turnaroundTime.trim() || '2 hours',
        description: description.trim(),
        isActive,
      });
      showToast(`Updated "${cleanName}" (${lockedCurrencySymbol}${numericPrice.toFixed(2)}).`);
    } else {
      addLabTest({
        testCode:
          testCode.trim() ||
          `LAB-${cleanName
            .replace(/[^A-Za-z0-9]/g, '')
            .toUpperCase()
            .slice(0, 6)}`,
        name: cleanName,
        category: category.trim() || 'Blood',
        sampleType: sampleType.trim() || 'N/A',
        price: numericPrice,
        turnaroundTime: turnaroundTime.trim() || '2 hours',
        description: description.trim(),
        isActive,
      });
      showToast(`Added new lab test "${cleanName}" (${lockedCurrencySymbol}${numericPrice.toFixed(2)}).`);
    }
    setIsModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteLabTest(deleteTarget.id);
    showToast(`Deleted "${deleteTarget.name}" from Lab & Diagnostics.`);
    setDeleteTarget(null);
  };

  const handleRestoreDefaults = () => {
    const hospId = currentUser?.hospitalId || 'HOSP-001';
    seedDefaultLabTestsForHospital(hospId);
    showToast('Loaded any missing default hospital lab & diagnostic tests.');
  };

  const getCategoryBadgeStyle = (cat: string) => {
    switch (cat) {
      case 'Blood':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'Imaging / Scan':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'Urine':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Cardiac':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'Hormonal':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'Microbiology':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-teal-600" />
            <span>Lab Tests &amp; Diagnostics Catalogue</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-teal-50 text-teal-800 border border-teal-200">
              {activeCount} Active / {labTests.length} Total
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Dedicated diagnostic catalogue for blood panels, imaging scans, urine tests, and microbiology. Only Active tests appear in Doctor ordering &amp; Patient Billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700"
            title="Hospital billing currency is locked by Super Admin"
          >
            <Lock className="w-3 h-3 text-amber-600" />
            <span>
              {lockedCurrencyCode} ({lockedCurrencySymbol})
            </span>
          </span>

          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Ensure standard hospital default tests are populated"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Lab Test</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] font-medium text-slate-500">Total Lab Tests</div>
          <div className="text-2xl font-bold text-slate-900 font-mono mt-0.5">{labTests.length}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Configured Investigations</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] font-medium text-slate-500">Active (Orderable &amp; Billed)</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono mt-0.5">{activeCount}</div>
          <div className="text-[10px] text-emerald-600 mt-0.5">Visible in Doctor &amp; Billing</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] font-medium text-slate-500">Inactive (Hidden)</div>
          <div className="text-2xl font-bold text-slate-500 font-mono mt-0.5">{inactiveCount}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Paused from ordering</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] font-medium text-slate-500">Diagnostic Categories</div>
          <div className="text-2xl font-bold text-teal-700 font-mono mt-0.5">{categoryOptions.length}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Blood, Imaging, Urine &amp; more</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by test name, code (e.g. LAB-CBC), specimen, or category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-teal-600 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Category:</span>
            <SearchableSelect
              value={selectedCategory}
              onChange={setSelectedCategory}
              options={[
                { value: 'ALL', label: 'All Categories' },
                ...categoryOptions.map((c) => ({ value: c, label: c })),
              ]}
              placeholder="All categories..."
              className="w-44 px-2 py-1 bg-white border border-slate-200 rounded text-xs outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Status:</span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded text-xs outline-none focus:border-teal-600"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Lab Tests Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Test Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Sample / Specimen Type</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTests.length > 0 ? (
                filteredTests.map((lt) => (
                  <tr
                    key={lt.id}
                    className={`hover:bg-slate-50/80 transition-colors ${!lt.isActive ? 'opacity-65 bg-slate-50/40' : ''}`}
                  >
                    <td className="px-4 py-3 font-mono font-bold text-teal-700 whitespace-nowrap">
                      {lt.testCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{lt.name}</div>
                      {lt.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-md line-clamp-1">
                          {lt.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getCategoryBadgeStyle(
                          lt.category
                        )}`}
                      >
                        {lt.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 text-[11px] font-medium">
                      {lt.sampleType || 'N/A'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {lockedCurrencySymbol}
                        {lt.price.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={lt.isActive}
                          aria-label={`Toggle ${lt.name} status (${lt.isActive ? 'Active' : 'Inactive'})`}
                          onClick={() => {
                            toggleLabTestStatus(lt.id);
                            showToast(
                              `"${lt.name}" marked ${!lt.isActive ? 'Active' : 'Inactive'}.`
                            );
                          }}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ${
                            lt.isActive ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition duration-200 ${
                              lt.isActive ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide min-w-[46px] ${
                            lt.isActive ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {lt.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(lt)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:text-teal-700 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded transition-colors cursor-pointer"
                          title="Edit test details & price"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(lt)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded transition-colors cursor-pointer"
                          title="Delete lab test"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500 text-xs">
                    No lab tests match your current search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Lab Test Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-teal-400" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  {editingTest ? 'Edit Lab / Diagnostic Test' : 'Add New Lab / Diagnostic Test'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4">
              {formError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Test Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={testCode}
                    onChange={(e) => setTestCode(e.target.value.toUpperCase())}
                    placeholder="e.g. LAB-VITD"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono font-bold outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setCategory(nextCat);
                      if ((nextCat === 'Imaging / Scan' || nextCat === 'Cardiac') && !editingTest) {
                        setSampleType('N/A');
                      } else if (nextCat === 'Urine' && !editingTest) {
                        setSampleType('Urine');
                      } else if (nextCat === 'Blood' && !editingTest) {
                        setSampleType('Blood (Serum)');
                      }
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-teal-600"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Test Name *
                </label>
                <input
                  type="text"
                  required
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="e.g. Vitamin D (25-OH Total)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Sample / Specimen Type *
                  </label>
                  <input
                    type="text"
                    required
                    list="lab-sample-type-suggestions"
                    value={sampleType}
                    onChange={(e) => setSampleType(e.target.value)}
                    placeholder="e.g. Blood, Urine, Swab, N/A"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-teal-600"
                  />
                  <datalist id="lab-sample-type-suggestions">
                    {SAMPLE_TYPE_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Price ({lockedCurrencyCode} {lockedCurrencySymbol}) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono font-bold outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Turnaround Time
                  </label>
                  <input
                    type="text"
                    value={turnaroundTime}
                    onChange={(e) => setTurnaroundTime(e.target.value)}
                    placeholder="e.g. 2 hours"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Status
                  </label>
                  <select
                    value={isActive ? 'ACTIVE' : 'INACTIVE'}
                    onChange={(e) => setIsActive(e.target.value === 'ACTIVE')}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-semibold outline-none focus:border-teal-600"
                  >
                    <option value="ACTIVE">Active (Orderable &amp; Billable)</option>
                    <option value="INACTIVE">Inactive (Hidden from Orders)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Clinical Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional preparation instructions or clinical summary..."
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-teal-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded shadow-xs cursor-pointer"
                >
                  {editingTest ? 'Save Changes' : 'Create Lab Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-rose-700 text-white flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider">
                Confirm Delete Lab Test
              </span>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="text-rose-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                Are you sure you want to delete{' '}
                <strong className="text-slate-900">{deleteTarget.name}</strong> ({deleteTarget.testCode})?
              </p>
              <p className="text-slate-500">
                Existing historical patient reports remain preserved, but this test will no longer be available for ordering or billing. (Tip: toggle Inactive if you want to temporarily hide it instead.)
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
              >
                Delete Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
