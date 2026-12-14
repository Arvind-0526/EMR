import React from 'react';
import { Patient } from '../../types/emr';
import { PatientPaymentDetailPanel } from './PatientPaymentDetailPanel';

interface CheckoutBillingModalProps {
  patient: Patient;
  onClose: () => void;
}

export const CheckoutBillingModal: React.FC<CheckoutBillingModalProps> = ({
  patient,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] p-4 flex items-center justify-center overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Front Desk Patient Billing and Settlement"
    >
      <div className="max-w-5xl w-full my-4 max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl">
        <PatientPaymentDetailPanel
          patient={patient}
          onClose={onClose}
          variant="modal"
        />
      </div>
    </div>
  );
};
