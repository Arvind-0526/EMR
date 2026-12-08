import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  Pencil,
  Pill,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { MEDICINES_DATA, MedicinePreset } from '../../data/medicines';
import { DoctorPrescriptionFavorite, PrescriptionItem } from '../../types/emr';
import { SearchableSelect } from '../common/SearchableSelect';
import {
  ALL_ROUTE_OPTIONS,
  calculatePrescribedQuantity,
  FREQUENCY_OPTIONS,
  getDurationSuggestions,
  getFormHelperProfile,
  getStrengthSuggestions,
  isPrnOrComplexSchedule,
  MEDICATION_FORMS,
  TIMING_OPTIONS,
} from './prescriptionHelpers';

interface DoctorPrescriptionSubTabProps {
  prescriptions: PrescriptionItem[];
  onChangePrescriptions: React.Dispatch<React.SetStateAction<PrescriptionItem[]>>;
  favorites: DoctorPrescriptionFavorite[];
  doctorId: string;
  doctorName: string;
  hospitalId?: string;
  onSaveFavorite: (
    fav: Omit<DoctorPrescriptionFavorite, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => void;
  onDeleteFavorite: (favoriteId: string) => void;
  onSaveDraft: () => void;
  onPrintRx: () => void;
  onSendToPharmacy: () => void;
  onCompleteAndSend: () => void;
  saveFeedback: string | null;
}

interface SmartInlineFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  suggestions: string[];
  onChange: (val: string) => void;
  filterOnType?: boolean;
  badgeText?: string;
  badgeAction?: { title: string; onClick: () => void };
}

const SmartInlineField: React.FC<SmartInlineFieldProps> = ({
  label,
  value,
  placeholder,
  suggestions,
  onChange,
  filterOnType = false,
  badgeText,
  badgeAction,
}) => {
  const [open, setOpen] = useState(false);

  const visibleSuggestions = useMemo(() => {
    if (!filterOnType || !value.trim()) return suggestions;
    const q = value.trim().toLowerCase();
    const filtered = suggestions.filter((s) => s.toLowerCase().includes(q));
    return filtered.length > 0 ? filtered : suggestions;
  }, [filterOnType, suggestions, value]);

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1 gap-1">
        <label className="text-[10px] font-medium text-slate-500 truncate">{label}</label>
        {badgeText && (
          <span className="text-[9px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.2 rounded inline-flex items-center gap-1 shrink-0">
            <span>{badgeText}</span>
            {badgeAction && (
              <button
                type="button"
                onClick={badgeAction.onClick}
                title={badgeAction.title}
                className="hover:text-teal-900 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </span>
        )}
      </div>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
      />
      {open && visibleSuggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-40 overflow-y-auto z-30 divide-y divide-slate-100">
          {visibleSuggestions.map((sug) => (
            <button
              key={sug}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(sug);
                setOpen(false);
              }}
              className="w-full px-2.5 py-1.5 text-left text-xs text-slate-800 hover:bg-teal-50 flex items-center justify-between cursor-pointer"
            >
              <span>{sug}</span>
              {sug.toLowerCase() === value.trim().toLowerCase() && (
                <Check className="w-3 h-3 text-teal-700" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const DoctorPrescriptionSubTab: React.FC<DoctorPrescriptionSubTabProps> = ({
  prescriptions,
  onChangePrescriptions,
  favorites,
  doctorId,
  doctorName,
  hospitalId,
  onSaveFavorite,
  onDeleteFavorite,
  onSaveDraft,
  onPrintRx,
  onSendToPharmacy,
  onCompleteAndSend,
  saveFeedback,
}) => {
  const [medSearchQuery, setMedSearchQuery] = useState('');
  const [showMedDropdown, setShowMedDropdown] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<{
    medicine: string;
    preset?: MedicinePreset;
  } | null>(null);

  // Favorites popover & save/edit modal state
  const [showFavoritesPanel, setShowFavoritesPanel] = useState(false);
  const [favSearchQuery, setFavSearchQuery] = useState('');
  const [favEditorOpen, setFavEditorOpen] = useState(false);
  const [editingFavId, setEditingFavId] = useState<string | null>(null);
  const [favNameInput, setFavNameInput] = useState('');
  const [favDraftItems, setFavDraftItems] = useState<Omit<PrescriptionItem, 'id'>[]>([]);
  const [favFeedback, setFavFeedback] = useState<string | null>(null);

  const matchingMedicines = useMemo(() => {
    const q = medSearchQuery.trim().toLowerCase();
    if (!q) return MEDICINES_DATA.slice(0, 12);
    return MEDICINES_DATA.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.defaultStrength.toLowerCase().includes(q) ||
        m.defaultForm.toLowerCase().includes(q)
    ).slice(0, 14);
  }, [medSearchQuery]);

  const filteredFavorites = useMemo(() => {
    const q = favSearchQuery.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.items.some((it) => it.medicine.toLowerCase().includes(q))
    );
  }, [favorites, favSearchQuery]);

  const buildPrescriptionFromPreset = (
    medName: string,
    preset?: MedicinePreset
  ): PrescriptionItem => {
    if (preset) {
      const autoQty = calculatePrescribedQuantity(
        preset.defaultDosage,
        preset.defaultFrequency,
        preset.defaultDuration,
        preset.defaultForm
      );
      return {
        id: `RX-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        medicine: preset.name,
        strength: preset.defaultStrength || '',
        form: preset.defaultForm || 'Tablet',
        dosage: preset.defaultDosage || '',
        frequency: preset.defaultFrequency || '',
        duration: preset.defaultDuration || '',
        quantity: autoQty || '',
        quantityManualOverride: false,
        timing: preset.defaultTiming || '',
        route: preset.defaultRoute || getFormHelperProfile(preset.defaultForm).defaultRoute,
        instructions: preset.instructions || '',
        doctorId,
      };
    }

    // Manual uncataloged medicine: populate ONLY medicine name; never invent strength, dosage, or frequency
    return {
      id: `RX-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      medicine: medName.trim(),
      strength: '',
      form: 'Tablet',
      dosage: '',
      frequency: '',
      duration: '',
      quantity: '',
      quantityManualOverride: false,
      timing: '',
      route: 'Oral',
      instructions: '',
      doctorId,
    };
  };

  const handleSelectOrAddMedicine = (
    medName: string,
    preset?: MedicinePreset,
    allowDuplicate = false
  ) => {
    const trimmed = medName.trim();
    if (!trimmed) return;

    const resolvedPreset =
      preset ||
      MEDICINES_DATA.find((m) => m.name.toLowerCase() === trimmed.toLowerCase());
    const canonicalName = resolvedPreset?.name || trimmed;

    const alreadyExists = prescriptions.some(
      (rx) => rx.medicine.trim().toLowerCase() === canonicalName.toLowerCase()
    );

    if (alreadyExists && !allowDuplicate) {
      setDuplicateWarning({ medicine: canonicalName, preset: resolvedPreset });
      setShowMedDropdown(false);
      return;
    }

    const item = buildPrescriptionFromPreset(canonicalName, resolvedPreset);
    onChangePrescriptions((prev) => [...prev, item]);
    setMedSearchQuery('');
    setShowMedDropdown(false);
    setDuplicateWarning(null);
  };

  const handleUpdateField = (
    id: string,
    field: keyof PrescriptionItem,
    value: string | boolean
  ) => {
    onChangePrescriptions((prev) =>
      prev.map((rx) => {
        if (rx.id !== id) return rx;
        const updated: PrescriptionItem = { ...rx, [field]: value };

        if (field === 'form' && typeof value === 'string') {
          const prevProfile = getFormHelperProfile(rx.form);
          const nextProfile = getFormHelperProfile(value);
          if (
            !rx.route ||
            rx.route === prevProfile.defaultRoute ||
            !nextProfile.routes.some((r) => r.toLowerCase() === rx.route.toLowerCase())
          ) {
            updated.route = nextProfile.defaultRoute;
          }
          if (!updated.quantityManualOverride) {
            const nextQty = calculatePrescribedQuantity(
              updated.dosage,
              updated.frequency,
              updated.duration,
              updated.form
            );
            updated.quantity = nextQty || '';
          }
        } else if (field === 'quantity') {
          updated.quantityManualOverride = true;
        } else if (
          field === 'dosage' ||
          field === 'frequency' ||
          field === 'duration'
        ) {
          if (!updated.quantityManualOverride) {
            const nextQty = calculatePrescribedQuantity(
              updated.dosage,
              updated.frequency,
              updated.duration,
              updated.form
            );
            updated.quantity = nextQty || '';
          }
        }

        return updated;
      })
    );
  };

  const handleResetAutoQuantity = (id: string) => {
    onChangePrescriptions((prev) =>
      prev.map((rx) => {
        if (rx.id !== id) return rx;
        const nextQty = calculatePrescribedQuantity(
          rx.dosage,
          rx.frequency,
          rx.duration,
          rx.form
        );
        return {
          ...rx,
          quantityManualOverride: false,
          quantity: nextQty || '',
        };
      })
    );
  };

  const handleRemoveMedicine = (id: string) => {
    onChangePrescriptions((prev) => prev.filter((rx) => rx.id !== id));
  };

  const handleMoveMedicine = (index: number, direction: -1 | 1) => {
    onChangePrescriptions((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const openSaveFavoriteModal = (itemsToSave: PrescriptionItem[], defaultName = '') => {
    if (itemsToSave.length === 0) return;
    setEditingFavId(null);
    setFavNameInput(defaultName);
    setFavDraftItems(
      itemsToSave.map(({ id: _omit, ...rest }) => ({
        ...rest,
        doctorId,
      }))
    );
    setFavEditorOpen(true);
    setShowFavoritesPanel(true);
  };

  const openEditFavoriteModal = (fav: DoctorPrescriptionFavorite) => {
    setEditingFavId(fav.id);
    setFavNameInput(fav.name);
    setFavDraftItems(fav.items.map((it) => ({ ...it })));
    setFavEditorOpen(true);
  };

  const handleUpdateFavoriteItemField = (
    idx: number,
    field: keyof Omit<PrescriptionItem, 'id'>,
    value: string
  ) => {
    setFavDraftItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it))
    );
  };

  const handleSaveFavoriteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = favNameInput.trim();
    if (!cleanName || favDraftItems.length === 0) return;

    onSaveFavorite({
      id: editingFavId || undefined,
      doctorId,
      doctorName,
      hospitalId,
      name: cleanName,
      items: favDraftItems,
    });
    setFavEditorOpen(false);
    setEditingFavId(null);
    setFavNameInput('');
    setFavFeedback(`Saved favorite "${cleanName}".`);
    setTimeout(() => setFavFeedback(null), 3500);
  };

  const handleApplyFavorite = (fav: DoctorPrescriptionFavorite) => {
    let addedCount = 0;
    let skippedCount = 0;

    onChangePrescriptions((prev) => {
      const existingNames = new Set(
        prev.map((rx) => rx.medicine.trim().toLowerCase())
      );
      const next = [...prev];
      fav.items.forEach((item, idx) => {
        const key = item.medicine.trim().toLowerCase();
        if (existingNames.has(key)) {
          skippedCount += 1;
          return;
        }
        existingNames.add(key);
        addedCount += 1;
        next.push({
          ...item,
          id: `RX-FAV-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          doctorId,
        });
      });
      return next;
    });

    setFavFeedback(
      addedCount > 0
        ? `Added ${addedCount} medication(s) from "${fav.name}"${
            skippedCount > 0 ? ` (${skippedCount} already present)` : ''
          }.`
        : `All medicines from "${fav.name}" are already in the prescription.`
    );
    setTimeout(() => setFavFeedback(null), 3500);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4">
        {/* Card Header: Preserved */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Pill className="w-4 h-4 text-teal-700" />
              <span>e-Prescription Builder</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Search medications to auto-fill verified catalog details, adjust units &amp; dose, or apply saved favorites.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFavoritesPanel((prev) => !prev)}
              className={`px-3 py-1.5 text-xs font-semibold border rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                showFavoritesPanel
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Star className="w-3.5 h-3.5 text-amber-500" />
              <span>My Favorites ({favorites.length})</span>
            </button>

            {prescriptions.length > 0 && (
              <button
                type="button"
                onClick={() => openSaveFavoriteModal(prescriptions)}
                className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Save current prescription list as a reusable favorite template"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Save Rx as Favorite</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSendToPharmacy}
              className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to Pharmacy</span>
            </button>
          </div>
        </div>

        {/* Full-Width Medicine Search Input */}
        <div className="relative">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={medSearchQuery}
              onFocus={() => setShowMedDropdown(true)}
              onBlur={() => setTimeout(() => setShowMedDropdown(false), 180)}
              onChange={(e) => {
                setMedSearchQuery(e.target.value);
                setShowMedDropdown(true);
                setDuplicateWarning(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (matchingMedicines.length === 1) {
                    handleSelectOrAddMedicine(matchingMedicines[0].name, matchingMedicines[0]);
                  } else if (medSearchQuery.trim()) {
                    handleSelectOrAddMedicine(medSearchQuery);
                  }
                }
              }}
              placeholder="Type medicine name (e.g. Paracetamol, Pantoprazole, Amoxicillin, Cetirizine...)"
              aria-label="Search medicine catalog"
              className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Selecting a catalog medicine populates verified details only; manual entries leave dose/strength for you to specify.
          </p>

          {showMedDropdown && (matchingMedicines.length > 0 || medSearchQuery.trim()) && (
            <div className="absolute left-0 right-0 top-[42px] bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto z-30 divide-y divide-slate-100">
              {matchingMedicines.map((m) => (
                <button
                  key={`${m.name}-${m.defaultStrength}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectOrAddMedicine(m.name, m);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs hover:bg-teal-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{m.name}</div>
                    <div className="text-[11px] text-slate-500">{m.category}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold">
                      {m.defaultStrength} · {m.defaultForm}
                    </span>
                  </div>
                </button>
              ))}

              {medSearchQuery.trim() &&
                !matchingMedicines.some(
                  (m) => m.name.toLowerCase() === medSearchQuery.trim().toLowerCase()
                ) && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOrAddMedicine(medSearchQuery);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs bg-slate-50 hover:bg-teal-50 text-teal-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add "{medSearchQuery.trim()}" manually</span>
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Accidental Duplicate Protection Banner */}
        {duplicateWarning && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{duplicateWarning.medicine}</strong> is already listed in this prescription.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleSelectOrAddMedicine(
                    duplicateWarning.medicine,
                    duplicateWarning.preset,
                    true
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] cursor-pointer"
              >
                Add Anyway
              </button>
              <button
                type="button"
                onClick={() => setDuplicateWarning(null)}
                className="text-amber-700 hover:text-amber-950 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Compact My Favorites Drawer */}
        {showFavoritesPanel && (
          <div className="p-3.5 bg-slate-50/90 border border-teal-200 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500" />
                <span className="text-xs font-bold text-slate-900">
                  My Favorites — {doctorName}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {prescriptions.length > 0 && !favEditorOpen && (
                  <button
                    type="button"
                    onClick={() => openSaveFavoriteModal(prescriptions)}
                    className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Favorite from Current Rx</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowFavoritesPanel(false)}
                  className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  aria-label="Close Favorites"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {favFeedback && (
              <div className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium">
                {favFeedback}
              </div>
            )}

            {/* Save / Edit Favorite Inline Form */}
            {favEditorOpen && (
              <form
                onSubmit={handleSaveFavoriteSubmit}
                className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    {editingFavId ? 'Edit Favorite Template' : 'Save Prescription Favorite'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFavEditorOpen(false);
                      setEditingFavId(null);
                    }}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    value={favNameInput}
                    onChange={(e) => setFavNameInput(e.target.value)}
                    placeholder="Favorite name (e.g. Fever Medication, Common Cold, Pain Relief)..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:border-teal-600"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Save Favorite ({favDraftItems.length})
                  </button>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {favDraftItems.map((it, idx) => (
                    <div
                      key={`${it.medicine}-${idx}`}
                      className="p-2 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-6 gap-1.5 items-center"
                    >
                      <input
                        type="text"
                        value={it.medicine}
                        onChange={(e) =>
                          handleUpdateFavoriteItemField(idx, 'medicine', e.target.value)
                        }
                        className="col-span-2 sm:col-span-2 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-semibold"
                        placeholder="Medicine"
                      />
                      <input
                        type="text"
                        value={it.strength}
                        onChange={(e) =>
                          handleUpdateFavoriteItemField(idx, 'strength', e.target.value)
                        }
                        className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px]"
                        placeholder="Strength"
                      />
                      <input
                        type="text"
                        value={it.dosage}
                        onChange={(e) =>
                          handleUpdateFavoriteItemField(idx, 'dosage', e.target.value)
                        }
                        className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px]"
                        placeholder="Dose"
                      />
                      <input
                        type="text"
                        value={it.duration}
                        onChange={(e) =>
                          handleUpdateFavoriteItemField(idx, 'duration', e.target.value)
                        }
                        className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px]"
                        placeholder="Duration"
                      />
                      <div className="flex items-center justify-end">
                        {favDraftItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setFavDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove item from favorite"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </form>
            )}

            {/* Search Saved Favorites */}
            {favorites.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={favSearchQuery}
                  onChange={(e) => setFavSearchQuery(e.target.value)}
                  placeholder="Search saved favorites..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-teal-600"
                />
              </div>
            )}

            {filteredFavorites.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {filteredFavorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-start justify-between gap-2 text-xs hover:border-teal-300 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{fav.name}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {fav.items.map((it) => `${it.medicine} ${it.strength}`.trim()).join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApplyFavorite(fav)}
                        className="px-2 py-1 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-semibold rounded-lg text-[11px] cursor-pointer"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditFavoriteModal(fav)}
                        className="p-1 text-slate-400 hover:text-teal-700 cursor-pointer"
                        title="Edit favorite"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFavorite(fav.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete favorite"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-white/60">
                No favorites saved yet for {doctorName}. Add medicines below and click "Save Rx as Favorite".
              </div>
            )}
          </div>
        )}

        {/* Medicine Cards List (Row 1 matches Image 2: Strength | Form | Frequency | Duration) */}
        {prescriptions.length > 0 ? (
          <div className="space-y-3">
            {prescriptions.map((rx, rxIdx) => {
              const formProfile = getFormHelperProfile(rx.form);
              const strengthSuggestions = getStrengthSuggestions(rx.form, rx.strength);
              const durationSuggestions = getDurationSuggestions(rx.duration);
              const routeOptions = Array.from(
                new Set([...formProfile.routes, ...ALL_ROUTE_OPTIONS])
              );
              const frequencySuggestions = Array.from(
                new Set([
                  ...FREQUENCY_OPTIONS.map((f) => f.label),
                  ...(rx.frequency ? [rx.frequency] : []),
                ])
              );
              const isPrn = isPrnOrComplexSchedule(rx.frequency);
              const needsPrnQuantity = isPrn && !(rx.quantity || '').trim();

              return (
                <div
                  key={`${rx.id || 'rx'}-${rxIdx}`}
                  className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs space-y-2.5"
                >
                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        #{rxIdx + 1}
                      </span>
                      <input
                        type="text"
                        value={rx.medicine}
                        onChange={(e) =>
                          handleUpdateField(rx.id, 'medicine', e.target.value)
                        }
                        aria-label={`Medicine Name #${rxIdx + 1}`}
                        className="font-bold text-slate-900 text-sm bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1 -mx-1 outline-none min-w-[140px] flex-1"
                      />
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {prescriptions.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={rxIdx === 0}
                            onClick={() => handleMoveMedicine(rxIdx, -1)}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={rxIdx === prescriptions.length - 1}
                            onClick={() => handleMoveMedicine(rxIdx, 1)}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openSaveFavoriteModal([rx], rx.medicine)}
                        className="p-1 text-slate-400 hover:text-amber-500 cursor-pointer"
                        title="Save this medication to My Favorites"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(rx.id)}
                        className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                        title="Delete medicine"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Row 1: Strength | Form | Frequency | Duration */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <SmartInlineField
                      label={`Strength (${formProfile.strengthUnits[0]})`}
                      value={rx.strength}
                      placeholder={`e.g. ${formProfile.defaultStrengthSuggestions[0]}`}
                      suggestions={strengthSuggestions}
                      onChange={(val) => handleUpdateField(rx.id, 'strength', val)}
                    />

                    <div>
                      <label className="text-[10px] font-medium text-slate-500 block mb-1">
                        Form
                      </label>
                      <SearchableSelect
                        value={rx.form}
                        onChange={(val) => handleUpdateField(rx.id, 'form', val)}
                        options={MEDICATION_FORMS.map((f) => ({ value: f, label: f }))}
                        placeholder="Form..."
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs outline-none bg-white focus:border-teal-600"
                      />
                    </div>

                    <SmartInlineField
                      label="Frequency"
                      value={rx.frequency}
                      placeholder="Once Daily, Twice Daily..."
                      suggestions={frequencySuggestions}
                      filterOnType
                      onChange={(val) => handleUpdateField(rx.id, 'frequency', val)}
                    />

                    <SmartInlineField
                      label="Duration"
                      value={rx.duration}
                      placeholder="Type number (e.g. 5)"
                      suggestions={durationSuggestions}
                      onChange={(val) => handleUpdateField(rx.id, 'duration', val)}
                    />
                  </div>

                  {/* Row 2: Dose | Route | Quantity | Timing */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <SmartInlineField
                      label={`Dose (${formProfile.doseUnitLabel})`}
                      value={rx.dosage}
                      placeholder={`e.g. ${formProfile.doseSuggestions[0]}`}
                      suggestions={formProfile.doseSuggestions}
                      filterOnType
                      onChange={(val) => handleUpdateField(rx.id, 'dosage', val)}
                    />

                    <SmartInlineField
                      label="Route"
                      value={rx.route}
                      placeholder={formProfile.defaultRoute}
                      suggestions={routeOptions}
                      filterOnType
                      onChange={(val) => handleUpdateField(rx.id, 'route', val)}
                    />

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-medium text-slate-500">
                          Quantity
                        </label>
                        {rx.quantity && !rx.quantityManualOverride && (
                          <span className="text-[9px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.2 rounded">
                            Auto
                          </span>
                        )}
                        {needsPrnQuantity && (
                          <span className="text-[9px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded">
                            Required (PRN)
                          </span>
                        )}
                        {rx.quantityManualOverride && (
                          <button
                            type="button"
                            onClick={() => handleResetAutoQuantity(rx.id)}
                            title="Recalculate automatically"
                            className="text-[9px] font-semibold text-slate-500 hover:text-teal-700 inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <span>Manual</span>
                            <RotateCcw className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={rx.quantity || ''}
                        onChange={(e) =>
                          handleUpdateField(rx.id, 'quantity', e.target.value)
                        }
                        placeholder={
                          isPrn ? 'Enter qty (PRN)' : `Auto (${formProfile.quantityPlural})`
                        }
                        className={`w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600 ${
                          needsPrnQuantity ? 'border-amber-400' : 'border-slate-300'
                        }`}
                      />
                    </div>

                    <SmartInlineField
                      label="Timing"
                      value={rx.timing}
                      placeholder="After Food..."
                      suggestions={TIMING_OPTIONS}
                      filterOnType
                      onChange={(val) => handleUpdateField(rx.id, 'timing', val)}
                    />
                  </div>

                  {/* Row 3: Instructions */}
                  <div>
                    <label className="text-[10px] font-medium text-slate-500 block mb-1">
                      Instructions
                    </label>
                    <input
                      type="text"
                      value={rx.instructions || ''}
                      onChange={(e) =>
                        handleUpdateField(rx.id, 'instructions', e.target.value)
                      }
                      placeholder="Additional administration instructions..."
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            No medications prescribed yet. Search the medicine catalog or apply a favorite above.
          </div>
        )}
      </div>

      {/* Bottom Action Bar matching workspace screenshots */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveDraft}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={onPrintRx}
            className="px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50/70 hover:bg-teal-100 border border-teal-200 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Rx</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {saveFeedback && (
            <span className="text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
              {saveFeedback}
            </span>
          )}
          <button
            type="button"
            onClick={onCompleteAndSend}
            className="px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Complete &amp; Send (Lab / Rx / Closure)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
