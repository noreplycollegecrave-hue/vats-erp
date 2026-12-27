import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export const VATS_DESIGN_TOKENS = {
  primary: '#12365A',
  secondary: '#245B8A',
  background: '#F5F7FA',
  surface: '#FFFFFF',
  text: '#172B3D',
  mutedText: '#64748B',
  border: '#E2E8F0',
  success: '#15803D',
  warning: '#B45309',
  danger: '#B91C1C',
} as const;
