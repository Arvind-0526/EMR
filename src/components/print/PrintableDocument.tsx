import React from 'react';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { Printer, X, Activity } from 'lucide-react';
import { formatTime12h, getHospitalDateTimeParts, getTimezoneShortLabel } from '../../utils/timezone';
import { buildPharmacyMedicineNote, formatUsd } from '../../utils/prescriptionPricingEngine';
import { buildConsolidatedVisitBill, formatBillingAmount, getCategoryBillingSummary } from '../../utils/consolidatedBilling';

export const PrintableDocument: React.FC = () => {
  const { printDoc, setPrintDoc, patients, hospitalTimezone } = useEMR();
  const { settings, services, doctorProfiles, labTests } = useAdmin();

  if (!printDoc) return null;

  const patient = patients.find((p) => p.id === printDoc.patientId);
  if (!patient) return null;

  const hospNow = getHospitalDateTimeParts(Date.now(), hospitalTimezone);
  const hospitalTitle = settings.hospitalName?.trim() || 'NexeraWe EMR Hospital';
  const hospitalSubline = [settings.hospitalTagline, settings.address, settings.city]
    .filter((v) => v && v.trim())
    .join(' · ') || 'Outpatient Clinical Department';
  const hospitalPhone = settings.contactPhone?.trim() || '';
  const hospitalReg = settings.registrationNumber?.trim() || '';
  const rxItems = patient.consultation?.prescriptions || [];
  const resolvedPharmacyNote =
    patient.consultation?.pharmacyNote ||
    (rxItems.length > 0
      ? buildPharmacyMedicineNote({
          patientId: patient.id,
          patientNumber: patient.patientNumber || patient.token || patient.id,
          patientName: patient.name,
          visitId: patient.consultation?.consultationId || patient.token || patient.id,
          doctorName: patient.doctor || 'Attending Doctor',
          doctorId: patient.consultation?.doctorId,
          prescriptions: rxItems,
        })
      : null);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 overflow-y-auto p-4 flex items-center justify-center printable-overlay">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .printable-overlay,
          .printable-area,
          .printable-area * {
            visibility: visible !important;
          }
          .printable-overlay {
            position: fixed !important;
            inset: 0 !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
          }
          .printable-area {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
            visibility: hidden !important;
          }
        }
      `}</style>
      <div className="bg-white rounded-lg shadow-2xl max-w-3xl w-full border border-slate-300 overflow-hidden printable-area my-8">
        {/* Modal Controls (Hidden in Print) */}
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-400" />
            <span className="font-bold text-xs uppercase tracking-wider">
              Document Preview · {printDoc.type.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded flex items-center gap-1 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Document</span>
            </button>
            <button
              onClick={() => setPrintDoc(null)}
              className="text-slate-400 hover:text-white p-1 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-8 text-slate-900 font-sans space-y-6 bg-white min-h-[600px]">
          {/* Hospital Letterhead Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-blue-600 flex items-center justify-center text-white font-bold">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  {hospitalTitle}
                </h1>
                <p className="text-xs text-slate-500">
                  {hospitalSubline}
                </p>
                {(hospitalPhone || hospitalReg) && (
                  <p className="text-[11px] text-slate-400">
                    {hospitalPhone ? `Phone: ${hospitalPhone}` : ''}
                    {hospitalPhone && hospitalReg ? ' · ' : ''}
                    {hospitalReg ? `Reg: ${hospitalReg}` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="text-right">
              <div className="text-xs font-mono font-bold text-slate-700">
                {patient.patientNumber || patient.id}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Date: {patient.consultation?.consultedAt || hospNow.dateStr}
              </div>
              <div className="text-[11px] font-mono font-bold text-teal-700 mt-0.5">
                Token: {patient.token}
              </div>
            </div>
          </div>

          {/* Patient Demographic Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 p-3 rounded text-xs">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Patient Name</span>
              <strong className="text-slate-900">{patient.name}</strong>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Patient ID / Age / Sex</span>
              <span className="font-mono text-slate-800">
                {patient.id} · {patient.age}y/{patient.gender[0]}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Consultant</span>
              <span className="text-slate-800 font-semibold">{patient.doctor}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Department</span>
              <span className="text-slate-800">{patient.department}</span>
            </div>
          </div>

          {/* DOCUMENT SPECIFIC VIEW 1: PRESCRIPTION */}
          {printDoc.type === 'prescription' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Official Outpatient Medical Prescription
                </h2>
                <span className="text-xl font-serif font-bold text-slate-800">℞</span>
              </div>

              {/* Diagnoses summary */}
              {patient.consultation?.diagnoses && patient.consultation.diagnoses.length > 0 && (
                <div className="text-xs">
                  <span className="font-bold text-slate-700">Diagnosis: </span>
                  <span>
                    {patient.consultation.diagnoses.map((d) => `${d.name} (${d.code})`).join('; ')}
                  </span>
                </div>
              )}

              {/* Prescription Items */}
              <div className="border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-2.5">#</th>
                      <th className="py-2 px-2.5">Medicine &amp; Strength</th>
                      <th className="py-2 px-2.5">Form / Route</th>
                      <th className="py-2 px-2.5">Dose &amp; Frequency</th>
                      <th className="py-2 px-2.5">Duration</th>
                      <th className="py-2 px-2.5">Qty</th>
                      <th className="py-2 px-2.5">Timing &amp; Instructions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {patient.consultation?.prescriptions?.map((item, idx) => (
                      <tr key={`${item.id || 'rx'}-${idx}`}>
                        <td className="py-2 px-2.5 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2 px-2.5 font-bold text-slate-900">
                          {item.medicine}
                          {item.strength ? ` (${item.strength})` : ''}
                        </td>
                        <td className="py-2 px-2.5">
                          <div>{item.form}</div>
                          <div className="text-[10px] text-slate-500">{item.route}</div>
                        </td>
                        <td className="py-2 px-2.5">
                          <div>{item.dosage || '—'}</div>
                          <div className="text-[10px] text-slate-500">{item.frequency || '—'}</div>
                        </td>
                        <td className="py-2 px-2.5 font-mono">{item.duration || '—'}</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-teal-800">
                          {item.quantity || '—'}
                        </td>
                        <td className="py-2 px-2.5 text-slate-600 text-[11px]">
                          {[item.timing, item.instructions].filter(Boolean).join(' · ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* General Advice */}
              {patient.consultation?.generalAdvice && patient.consultation.generalAdvice.length > 0 && (
                <div className="bg-slate-50 p-3 rounded border border-slate-200 text-xs">
                  <div className="font-bold text-slate-700 mb-1">General Medical Advice:</div>
                  <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                    {patient.consultation.generalAdvice.map((adv, i) => (
                      <li key={i}>{adv}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Compact Pricing Summary if inventory-backed medicines are present */}
              {resolvedPharmacyNote && resolvedPharmacyNote.totalRetailValue > 0 && (
                <div className="border border-slate-200 rounded p-3 bg-slate-50/70 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-700">
                    $2.00 Free Allowance Used:{' '}
                    <span className="font-mono text-emerald-700">
                      {formatUsd(resolvedPharmacyNote.freeAllowanceUsedBuyingCost)}
                    </span>
                    {' · '}Retail:{' '}
                    <span className="font-mono">
                      {formatUsd(resolvedPharmacyNote.totalRetailValue)}
                    </span>
                    {' · '}Subsidy:{' '}
                    <span className="font-mono text-teal-700">
                      -{formatUsd(resolvedPharmacyNote.totalDiscountSubsidy)}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900">
                    Net Patient Payable:{' '}
                    <span className="font-mono">
                      {formatUsd(resolvedPharmacyNote.netAmountPayable)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DOCUMENT SPECIFIC VIEW 2: LAB REPORT */}
          {printDoc.type === 'labReport' && (
            <div className="space-y-4">
              <div className="border-b border-slate-200 pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Diagnostic Pathology & Laboratory Report
                </h2>
                <div className="text-xs text-slate-500">
                  Sample Processed: Fully Automated Hematology & Chemistry Analyzer
                </div>
              </div>

              {patient.consultation?.labOrders?.map((order) => (
                <div key={order.id} className="border border-slate-200 rounded p-4 space-y-3">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-200 text-xs font-bold text-slate-800">
                    <span>{order.testName}</span>
                    <span className="font-mono text-teal-800 bg-teal-50 px-2 py-0.5 rounded">
                      Order #{order.id} · Completed
                    </span>
                  </div>

                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-1.5 px-3">Test Parameter</th>
                        <th className="py-1.5 px-3">Observed Value</th>
                        <th className="py-1.5 px-3">Unit</th>
                        <th className="py-1.5 px-3">Reference Interval</th>
                        <th className="py-1.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {order.results?.map((res, i) => (
                        <tr key={i}>
                          <td className="py-2 px-3 font-semibold text-slate-800">{res.name}</td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900">{res.value}</td>
                          <td className="py-2 px-3 text-slate-500 font-mono">{res.unit}</td>
                          <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{res.refRange}</td>
                          <td className="py-2 px-3">
                            <span className="font-bold text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                              {res.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {/* DOCUMENT SPECIFIC VIEW 3: DISCHARGE SUMMARY */}
          {printDoc.type === 'dischargeSummary' && (
            <div className="space-y-4">
              <div className="border-b border-slate-200 pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Patient Discharge & Clinical Summary
                </h2>
                <div className="text-xs text-slate-500">
                  Discharge Status: <strong>{patient.consultation?.discharge?.dischargeCondition || 'Improved'}</strong>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <strong className="block text-slate-700 mb-0.5 font-bold uppercase text-[11px]">
                    1. Primary Diagnosis
                  </strong>
                  <div className="p-2 bg-slate-50 rounded border border-slate-200">
                    {patient.consultation?.diagnoses?.map((d) => `${d.name} (${d.code})`).join('; ') || 'Common Cold'}
                  </div>
                </div>

                <div>
                  <strong className="block text-slate-700 mb-0.5 font-bold uppercase text-[11px]">
                    2. Clinical Course & Treatment Summary
                  </strong>
                  <div className="p-2 bg-slate-50 rounded border border-slate-200 text-slate-700">
                    {patient.consultation?.doctorNotes || 'Patient evaluated in outpatient clinic. Physiological parameters stabilized. Prescription issued.'}
                  </div>
                </div>

                <div>
                  <strong className="block text-slate-700 mb-0.5 font-bold uppercase text-[11px]">
                    3. Discharge Medications
                  </strong>
                  <div className="border border-slate-200 rounded divide-y divide-slate-100">
                    {patient.consultation?.prescriptions?.map((rx) => (
                      <div key={rx.id} className="p-2 flex justify-between font-medium">
                        <span>{rx.medicine} {rx.strength} ({rx.form})</span>
                        <span className="text-slate-500">{rx.dosage} · {rx.frequency} for {rx.duration}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <strong className="block text-slate-700 mb-0.5 font-bold uppercase text-[11px]">
                    4. Dietary & Emergency Instructions
                  </strong>
                  <div className="p-2 bg-amber-50/60 border border-amber-200 rounded text-slate-800 space-y-1">
                    <div>{patient.consultation?.discharge?.dietAdvice || 'Light nutritious home diet.'}</div>
                    <div className="text-red-700 font-medium">
                      {patient.consultation?.discharge?.emergencyInstructions || 'Visit emergency room if high fever or breathing distress develops.'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENT SPECIFIC VIEW 4: TOKEN SLIP */}
          {printDoc.type === 'tokenSlip' && (
            <div className="p-6 text-center space-y-3 border-2 border-dashed border-slate-300 rounded">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Outpatient Registration Token
              </div>
              <div className="font-mono text-4xl font-extrabold text-blue-700">
                {patient.token}
              </div>
              <div className="text-sm font-bold text-slate-900">{patient.name}</div>
              <div className="text-xs text-slate-500 font-mono">Patient ID: {patient.id}</div>
              <div className="pt-2 border-t border-slate-200 text-xs">
                <div>Assigned Consultant: <strong>{patient.doctor}</strong></div>
                <div>Department: {patient.department}</div>
                {patient.appointmentType === 'Appointment' &&
                  patient.appointmentDate &&
                  patient.appointmentTime && (
                    <div className="mt-1 font-mono font-semibold text-indigo-800">
                      Scheduled: {patient.appointmentDate} · {formatTime12h(patient.appointmentTime)} (
                      {getTimezoneShortLabel(patient.appointmentTimezone || hospitalTimezone)})
                      {patient.appointmentStatus ? ` · ${patient.appointmentStatus}` : ''}
                    </div>
                  )}
                <div className="text-slate-400 mt-1">Please proceed to Nurse Station for Vitals Recording</div>
              </div>
            </div>
          )}

          {/* DOCUMENT SPECIFIC VIEW 5: STRUCTURED PHARMACY MEDICINE NOTE */}
          {printDoc.type === 'pharmacyNote' && (
            <div className="space-y-4">
              <div className="border-b border-slate-200 pb-2 flex flex-wrap justify-between items-start gap-2">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                    Pharmacy Medicine Note &amp; Counter Billing Summary
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Includes live batch allocation, unit breakdown, and $2.00 buying-cost free allowance calculation.
                  </p>
                </div>
                <div className="text-right text-[11px] font-mono text-slate-600">
                  <div>Visit ID: <strong>{resolvedPharmacyNote?.visitId || patient.token}</strong></div>
                  <div>
                    Generated:{' '}
                    {resolvedPharmacyNote?.generatedAt
                      ? new Date(resolvedPharmacyNote.generatedAt).toLocaleString()
                      : `${hospNow.dateStr} ${hospNow.timeStr}`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded p-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-[10px]">Patient Name</span>
                  <strong>{resolvedPharmacyNote?.patientName || patient.name}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Patient ID</span>
                  <strong className="font-mono">{resolvedPharmacyNote?.patientId || patient.id}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Visit ID</span>
                  <strong className="font-mono">{resolvedPharmacyNote?.visitId || patient.token}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Prescribing Doctor</span>
                  <strong>{resolvedPharmacyNote?.doctorName || patient.doctor}</strong>
                </div>
              </div>

              {resolvedPharmacyNote && resolvedPharmacyNote.lines.length > 0 ? (
                <>
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <table className="w-full text-[11px] text-left border-collapse">
                      <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-2.5">Code</th>
                          <th className="py-2 px-2.5">Medicine &amp; Batch</th>
                          <th className="py-2 px-2.5 text-right">Qty / Unit</th>
                          <th className="py-2 px-2.5">Unit Breakdown &amp; Tag</th>
                          <th className="py-2 px-2.5 text-right">Retail / Unit</th>
                          <th className="py-2 px-2.5 text-right">Patient / Unit</th>
                          <th className="py-2 px-2.5 text-right">Line Payable</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {resolvedPharmacyNote.lines.map((line, i) => (
                          <tr key={`${line.medicineCode || line.medicineName}-${i}`}>
                            <td className="py-2 px-2.5 font-mono text-slate-500">
                              {line.medicineCode || '-'}
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-bold text-slate-900">{line.medicineName}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                Batch: {line.batchNumber || 'Catalog'}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-semibold text-slate-800">
                              {line.prescribedQty} {line.unitType}
                            </td>
                            <td className="py-2 px-2.5">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold mb-0.5 ${
                                  line.primaryTag === 'FREE ($2.00 Rule)'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : line.primaryTag === '50% OFF RETAIL'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {line.primaryTag}
                              </span>
                              <div className="text-[10px] text-slate-600">{line.unitBreakdown}</div>
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                              {formatUsd(line.retailUnitPrice)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-slate-700">
                              {formatUsd(line.patientUnitPrice)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-bold text-slate-900">
                              {formatUsd(line.linePayableTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Prescription Financial Summary */}
                  <div className="bg-slate-50 border border-slate-200 rounded p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        Free Allowance Used (Buying Cost)
                      </div>
                      <div className="text-base font-bold font-mono text-emerald-700 mt-0.5">
                        {formatUsd(resolvedPharmacyNote.freeAllowanceUsedBuyingCost)} /{' '}
                        {formatUsd(resolvedPharmacyNote.freeBuyingLimit)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        Total Retail Value
                      </div>
                      <div className="text-base font-bold font-mono text-slate-800 mt-0.5">
                        {formatUsd(resolvedPharmacyNote.totalRetailValue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        Total Discount / Subsidy Applied
                      </div>
                      <div className="text-base font-bold font-mono text-teal-700 mt-0.5">
                        -{formatUsd(resolvedPharmacyNote.totalDiscountSubsidy)}
                      </div>
                    </div>
                    <div className="bg-white border border-teal-200 rounded p-2">
                      <div className="text-[10px] uppercase tracking-wider text-teal-800 font-semibold">
                        Net Amount Payable by Patient
                      </div>
                      <div className="text-lg font-extrabold font-mono text-slate-900 mt-0.5">
                        {formatUsd(resolvedPharmacyNote.netAmountPayable)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded">
                  No medications recorded for this visit.
                </div>
              )}
            </div>
          )}

          {/* DOCUMENT SPECIFIC VIEW 5B: PAID LABORATORY REQUISITION & FEE SLIP */}
          {printDoc.type === 'paidLabSlip' && (() => {
            const resolvedBill = buildConsolidatedVisitBill({
              patient,
              services,
              doctorProfiles,
              labTests,
              settings,
              existingBilling: patient.billing || null,
            });
            const catSummary = getCategoryBillingSummary(resolvedBill);
            const labSummary = catSummary.Laboratory;
            const labReceipts = (resolvedBill.payments || []).filter(
              (tx) => tx.scope === 'LAB' || tx.scope === 'FULL_BALANCE'
            );
            const fmt = (n: number) =>
              formatBillingAmount(n, resolvedBill.currencySymbol, resolvedBill.currencyCode);
            const isLabSettled = labSummary.total > 0 && labSummary.due <= 0;
            const labOrdersList = patient.consultation?.labOrders || [];

            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                      Hospital Laboratory Requisition &amp; Fee Slip
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Invoice: <strong className="font-mono text-slate-800">{resolvedBill.invoiceNumber}</strong>
                      {labReceipts.length > 0 && (
                        <>
                          {' · '}Receipt(s):{' '}
                          <strong className="font-mono text-teal-800">
                            {labReceipts.map((r) => r.receiptNumber).join(', ')}
                          </strong>
                        </>
                      )}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 text-xs font-extrabold rounded border uppercase tracking-wider ${
                      isLabSettled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : labSummary.paid > 0
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-rose-50 text-rose-800 border-rose-300'
                    }`}
                  >
                    {isLabSettled ? 'LAB FEE PAID' : labSummary.paid > 0 ? 'PARTIAL PAID' : 'FEE DUE'}
                  </span>
                </div>

                {labOrdersList.length > 0 ? (
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-2.5">#</th>
                          <th className="py-2 px-2.5">Diagnostic Test</th>
                          <th className="py-2 px-2.5">Category / Sample</th>
                          <th className="py-2 px-2.5">Urgency</th>
                          <th className="py-2 px-2.5 text-right">Fee</th>
                          <th className="py-2 px-2.5 text-center">Payment Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {labOrdersList.map((order, idx) => {
                          const billLine = resolvedBill.items.find(
                            (i) => i.category === 'Laboratory' && i.sourceRef === `LAB:${order.id}`
                          );
                          const catalogMeta = labTests.find(
                            (lt) => lt.name.toLowerCase() === order.testName.toLowerCase()
                          );
                          const itemPaid = (billLine?.dueAmount ?? (billLine?.totalPrice || 0)) <= 0 && (billLine?.paidAmount || 0) > 0;
                          return (
                            <tr key={order.id}>
                              <td className="py-2 px-2.5 font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-2.5 font-semibold text-slate-900">{order.testName}</td>
                              <td className="py-2 px-2.5 text-slate-600">
                                {order.category}
                                {catalogMeta?.sampleType ? ` · ${catalogMeta.sampleType}` : ''}
                              </td>
                              <td className="py-2 px-2.5">
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${
                                    order.urgency === 'Stat'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {order.urgency}
                                </span>
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono font-bold text-slate-900">
                                {fmt(billLine?.totalPrice || 0)}
                              </td>
                              <td className="py-2 px-2.5 text-center">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                                    itemPaid
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {itemPaid ? 'PAID' : 'DUE'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded">
                    No laboratory tests ordered for this visit yet.
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 p-3 bg-teal-50/60 border border-teal-200 rounded text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold">Total Lab Charges</div>
                    <div className="font-mono font-bold text-slate-900">{fmt(labSummary.total)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-emerald-700 uppercase font-bold">Lab Fee Paid</div>
                    <div className="font-mono font-bold text-emerald-800">{fmt(labSummary.paid)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-amber-800 uppercase font-bold">Lab Balance Due</div>
                    <div className="font-mono font-extrabold text-slate-900">{fmt(labSummary.due)}</div>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600">
                  <strong>Instructions:</strong> Please present this slip at the Hospital Laboratory / Diagnostic Desk for specimen collection or scan, then return to Dr. {patient.doctor} once results are ready.
                </div>
              </div>
            );
          })()}

          {/* DOCUMENT SPECIFIC VIEW 6: CONSOLIDATED INVOICE / PAYMENT RECEIPT */}
          {(printDoc.type === 'consolidatedInvoice' || printDoc.type === 'recordsBundle') && (() => {
            const resolvedBill = buildConsolidatedVisitBill({
              patient,
              services,
              doctorProfiles,
              labTests,
              settings,
              existingBilling: patient.billing || null,
            });
            const fmt = (n: number) =>
              formatBillingAmount(n, resolvedBill.currencySymbol, resolvedBill.currencyCode);
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                      Consolidated Outpatient Invoice &amp; Receipt
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Invoice No: <strong className="font-mono text-slate-800">{resolvedBill.invoiceNumber}</strong>
                      {' · '}Payment Status: <strong className={resolvedBill.paymentStatus === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}>{resolvedBill.paymentStatus}</strong>
                      {' · '}Method: <strong>{resolvedBill.paymentMethod}</strong>
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 text-xs font-bold rounded border ${resolvedBill.paymentStatus === 'Paid' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                    {resolvedBill.paymentStatus.toUpperCase()}
                  </span>
                </div>

                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2.5">#</th>
                        <th className="py-2 px-2.5">Category</th>
                        <th className="py-2 px-2.5">Service / Item Description</th>
                        <th className="py-2 px-2.5 text-right">Qty</th>
                        <th className="py-2 px-2.5 text-right">Unit Rate</th>
                        <th className="py-2 px-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resolvedBill.items.map((item, idx) => (
                        <tr key={item.id}>
                          <td className="py-2 px-2.5 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-2.5 font-semibold text-slate-700">{item.category}</td>
                          <td className="py-2 px-2.5 text-slate-900">{item.description}</td>
                          <td className="py-2 px-2.5 text-right font-mono">{item.quantity}</td>
                          <td className="py-2 px-2.5 text-right font-mono">{fmt(item.unitPrice)}</td>
                          <td className="py-2 px-2.5 text-right font-mono font-bold text-slate-900">{fmt(item.totalPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold">Consultation</div>
                    <div className="font-mono font-bold text-slate-900">{fmt(resolvedBill.consultationTotal)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold">Procedures</div>
                    <div className="font-mono font-bold text-slate-900">{fmt(resolvedBill.procedureTotal)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold">Lab Tests</div>
                    <div className="font-mono font-bold text-slate-900">{fmt(resolvedBill.labTotal)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold">Pharmacy</div>
                    <div className="font-mono font-bold text-slate-900">{fmt(resolvedBill.pharmacyTotal)}</div>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-200 rounded p-1.5">
                    <div className="text-[10px] text-emerald-700 uppercase font-bold">Paid Total</div>
                    <div className="font-mono font-extrabold text-sm text-emerald-800">{fmt(resolvedBill.paidTotal ?? 0)}</div>
                  </div>
                  <div className="bg-white border border-slate-300 rounded p-1.5">
                    <div className="text-[10px] text-slate-600 uppercase font-bold">Balance Due</div>
                    <div className="font-mono font-extrabold text-sm text-slate-900">
                      {fmt(resolvedBill.balanceDue ?? Math.max(0, resolvedBill.grandTotal - (resolvedBill.paidTotal ?? 0)))}
                    </div>
                  </div>
                </div>

                {(resolvedBill.payments || []).length > 0 && (
                  <div className="border border-slate-200 rounded p-2.5 text-[11px] bg-white space-y-1">
                    <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                      Payment Transactions Recorded
                    </div>
                    {(resolvedBill.payments || []).map((tx) => (
                      <div key={tx.id} className="flex justify-between font-mono text-slate-700">
                        <span>
                          {tx.receiptNumber} · {tx.scope.replace(/_/g, ' ')} ({tx.paymentMethod}) ·{' '}
                          {tx.paidAtDisplay || tx.paidAt.slice(11, 16)}
                        </span>
                        <span className="font-bold text-emerald-700">{fmt(tx.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* DOCUMENT SPECIFIC VIEW 7: REFERRAL LETTER */}
          {(printDoc.type === 'referralSummary' || (printDoc.type === 'recordsBundle' && patient.consultation?.referral)) && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="border-b border-slate-200 pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Specialist Referral Letter
                </h2>
              </div>
              {patient.consultation?.referral ? (
                <div className="p-3 bg-teal-50/50 border border-teal-200 rounded text-xs space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">Referring Clinician</span>
                      <span className="font-semibold text-slate-900">{patient.consultation.referral.referringDoctor}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">Target Specialty / Specialist</span>
                      <span className="font-semibold text-teal-900">
                        {patient.consultation.referral.department}
                        {patient.consultation.referral.specialistName ? ` (${patient.consultation.referral.specialistName})` : ''}
                      </span>
                    </div>
                  </div>
                  {patient.consultation.referral.reasons.length > 0 && (
                    <div>
                      <span className="font-bold text-slate-700">Reason(s) for Referral: </span>
                      <span>{patient.consultation.referral.reasons.join(', ')}</span>
                    </div>
                  )}
                  {patient.consultation.referral.notes && (
                    <div>
                      <span className="font-bold text-slate-700">Clinical Referral Notes: </span>
                      <span>{patient.consultation.referral.notes}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-4 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded">
                  No specialist referral recorded for this visit.
                </div>
              )}
            </div>
          )}

          {/* EXTRA BUNDLE SECTIONS: Rx, Lab Reports, & Discharge/Follow-Up Summary */}
          {printDoc.type === 'recordsBundle' && (
            <div className="space-y-5 pt-2 border-t border-slate-300">
              {rxItems.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                    Outpatient e-Prescription ({rxItems.length} item(s))
                  </h3>
                  <table className="w-full text-xs text-left border border-slate-200">
                    <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-1.5 px-2">#</th>
                        <th className="py-1.5 px-2">Medicine</th>
                        <th className="py-1.5 px-2">Dosage &amp; Frequency</th>
                        <th className="py-1.5 px-2">Duration</th>
                        <th className="py-1.5 px-2">Timing / Instructions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rxItems.map((rx, idx) => (
                        <tr key={`${rx.id || 'brx'}-${idx}`}>
                          <td className="py-1.5 px-2 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-1.5 px-2 font-semibold text-slate-900">
                            {rx.medicine} {rx.strength ? `(${rx.strength})` : ''}
                          </td>
                          <td className="py-1.5 px-2">{rx.dosage} · {rx.frequency}</td>
                          <td className="py-1.5 px-2">{rx.duration}</td>
                          <td className="py-1.5 px-2 text-slate-600">{rx.timing} {rx.instructions ? `· ${rx.instructions}` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {patient.consultation?.labOrders && patient.consultation.labOrders.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                    Laboratory &amp; Diagnostic Reports ({patient.consultation.labOrders.length})
                  </h3>
                  <div className="space-y-2">
                    {patient.consultation.labOrders.map((lo) => (
                      <div key={lo.id} className="p-2.5 border border-slate-200 rounded text-xs">
                        <div className="flex justify-between font-bold text-slate-800 mb-1">
                          <span>{lo.testName}</span>
                          <span className="font-mono text-[11px]">{lo.status}</span>
                        </div>
                        {lo.results && lo.results.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] text-slate-700">
                            {lo.results.map((r, i) => (
                              <div key={i} className="bg-slate-50 px-2 py-1 rounded">
                                <span className="font-semibold">{r.name}:</span> {r.value} {r.unit} ({r.status})
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(patient.consultation?.discharge || patient.consultation?.followUp) && (
                <div className="p-3 bg-emerald-50/40 border border-emerald-200 rounded text-xs space-y-1.5">
                  <h3 className="font-bold uppercase tracking-wider text-emerald-900">
                    Discharge &amp; Follow-Up Instructions
                  </h3>
                  {patient.consultation.discharge && (
                    <div>
                      <span className="font-semibold">Status:</span>{' '}
                      {patient.consultation.discharge.outcomeStatus || patient.consultation.discharge.dischargeCondition}
                      {patient.consultation.discharge.additionalInstructions
                        ? ` · ${patient.consultation.discharge.additionalInstructions}`
                        : ''}
                    </div>
                  )}
                  {patient.consultation.followUp && (
                    <div>
                      <span className="font-semibold text-blue-800">Next Follow-Up Appointment:</span>{' '}
                      {patient.consultation.followUp.date} at {patient.consultation.followUp.time} with{' '}
                      {patient.consultation.followUp.doctor} ({patient.consultation.followUp.reason})
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Signature & Disclaimer Footer */}
          <div className="pt-8 border-t border-slate-200 flex justify-between items-end text-xs text-slate-500">
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">Hospital Seal</div>
              <div className="w-20 h-10 border border-slate-200 rounded flex items-center justify-center text-[10px] text-slate-300 font-mono mt-1">
                SEAL
              </div>
            </div>

            <div className="text-right">
              <div className="font-serif italic text-base text-slate-800">
                {patient.doctor || 'Dr. Arun Kumar, MD'}
              </div>
              <div className="text-[10px] border-t border-slate-300 pt-1 mt-1 text-slate-600 font-medium">
                Authorized Medical Practitioner Signature
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
