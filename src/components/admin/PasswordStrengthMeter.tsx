import React from 'react';
import { Check, X, ShieldCheck, ShieldAlert } from 'lucide-react';

export interface PasswordCriterion {
  id: string;
  label: string;
  points: number;
  met: boolean;
}

export interface PasswordStrengthResult {
  score: number;
  maxScore: 10;
  isStrong: boolean;
  label: 'Empty' | 'Weak' | 'Moderate' | 'Strong' | 'Very Strong';
  criteria: PasswordCriterion[];
}

export const evaluatePasswordStrength = (password: string): PasswordStrengthResult => {
  const criteria: PasswordCriterion[] = [
    {
      id: 'length8',
      label: 'At least 8 characters',
      points: 2,
      met: password.length >= 8,
    },
    {
      id: 'length12',
      label: '12+ characters (bonus)',
      points: 1,
      met: password.length >= 12,
    },
    {
      id: 'lowercase',
      label: 'Lowercase letter (a–z)',
      points: 1,
      met: /[a-z]/.test(password),
    },
    {
      id: 'uppercase',
      label: 'Uppercase letter (A–Z)',
      points: 2,
      met: /[A-Z]/.test(password),
    },
    {
      id: 'number',
      label: 'Number (0–9)',
      points: 2,
      met: /[0-9]/.test(password),
    },
    {
      id: 'special',
      label: 'Special symbol (!@#$...)',
      points: 2,
      met: /[^A-Za-z0-9\s]/.test(password),
    },
  ];

  const score = criteria.reduce((sum, item) => sum + (item.met ? item.points : 0), 0);

  let label: PasswordStrengthResult['label'] = 'Empty';
  if (password.length > 0) {
    if (score < 5) label = 'Weak';
    else if (score < 8) label = 'Moderate';
    else if (score < 10) label = 'Strong';
    else label = 'Very Strong';
  }

  return {
    score,
    maxScore: 10,
    isStrong: score >= 8,
    label,
    criteria,
  };
};

interface PasswordStrengthMeterProps {
  password: string;
  confirmPassword?: string;
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({
  password,
  confirmPassword,
}) => {
  const { score, maxScore, isStrong, label, criteria } = evaluatePasswordStrength(password);

  const barColor =
    score === 0
      ? 'bg-slate-200'
      : score < 5
      ? 'bg-red-500'
      : score < 8
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const badgeStyle =
    score === 0
      ? 'bg-slate-100 text-slate-600 border-slate-200'
      : score < 5
      ? 'bg-red-50 text-red-700 border-red-200'
      : score < 8
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  const hasConfirm = typeof confirmPassword === 'string' && confirmPassword.length > 0;
  const passwordsMatch = hasConfirm && password === confirmPassword;

  return (
    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-2 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-700">
          {isStrong ? (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          )}
          <span>Password Strength Meter</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={`px-1.5 py-0.5 rounded border font-mono font-bold text-[10px] ${badgeStyle}`}>
            {score} / {maxScore} pts{password.length > 0 ? ` · ${label}` : ''}
          </span>
          <span
            className={`text-[10px] font-semibold ${
              isStrong ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {isStrong ? '8/10 Met' : 'Min 8/10 required'}
          </span>
        </div>
      </div>

      {/* 10-point segmented meter */}
      <div className="grid grid-cols-10 gap-1" aria-label={`Password strength ${score} out of 10`}>
        {Array.from({ length: maxScore }).map((_, idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-xs transition-colors ${
              idx < score ? barColor : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      {/* Criteria checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
        {criteria.map((c) => (
          <div
            key={c.id}
            className={`flex items-center justify-between text-[10px] ${
              c.met ? 'text-emerald-700 font-medium' : 'text-slate-500'
            }`}
          >
            <span className="flex items-center gap-1">
              {c.met ? (
                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
              ) : (
                <X className="w-3 h-3 text-slate-400 shrink-0" />
              )}
              <span>{c.label}</span>
            </span>
            <span className="font-mono text-[10px]">+{c.points}</span>
          </div>
        ))}
      </div>

      {hasConfirm && (
        <div
          className={`pt-1.5 border-t border-slate-200 flex items-center gap-1 text-[10px] font-semibold ${
            passwordsMatch ? 'text-emerald-700' : 'text-red-600'
          }`}
        >
          {passwordsMatch ? (
            <>
              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>Passwords match</span>
            </>
          ) : (
            <>
              <X className="w-3 h-3 text-red-600 shrink-0" />
              <span>Passwords do not match</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
