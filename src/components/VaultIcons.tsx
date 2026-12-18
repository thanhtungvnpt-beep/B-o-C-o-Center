import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Clock,
  Factory,
  Settings,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { ReportIconKey } from '../types/vault';

export const ReportTypeIcon: React.FC<{ iconKey: ReportIconKey; className?: string }> = ({
  iconKey,
  className = 'h-5 w-5',
}) => {
  switch (iconKey) {
    case 'settings':
      return <Settings className={`${className} text-blue-600`} aria-hidden="true" />;
    case 'alert':
      return <AlertTriangle className={`${className} text-red-600`} aria-hidden="true" />;
    case 'wrench':
      return <Wrench className={`${className} text-blue-600`} aria-hidden="true" />;
    case 'chart':
      return <BarChart3 className={`${className} text-blue-700`} aria-hidden="true" />;
    case 'clock':
      return <Clock className={`${className} text-sky-600`} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={`${className} text-emerald-600`} aria-hidden="true" />;
    case 'factory':
      return <Factory className={`${className} text-indigo-600`} aria-hidden="true" />;
    default:
      return <ClipboardList className={`${className} text-blue-600`} aria-hidden="true" />;
  }
};

export function getVendorShortBadge(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (normalized === 'DREAM TECH') return 'DT';
  if (normalized === 'HOJEONGB') return 'H';
  if (normalized === 'HOJEONG VINA') return 'H';
  if (normalized === 'HSTEC') return 'H';
  if (normalized === 'KTECH') return 'K';
  return normalized.slice(0, 4);
}
