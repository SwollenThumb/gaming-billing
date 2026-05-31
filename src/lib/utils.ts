import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return `¥${amount.toFixed(2)}`;
}

export function formatDate(date: string | null): string {
  if (!date) return '-';
  return date.replace('T', ' ').slice(0, 16);
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}分钟`;
  if (m === 0) return `${h}小时`;
  return `${h}小时${m}分钟`;
}

export function getElapsedMinutes(startTime: string | null): number {
  if (!startTime) return 0;
  return Math.floor((Date.now() - new Date(startTime.replace(' ', 'T')).getTime()) / 60000);
}

export const DEVICE_ICONS: Record<string, string> = {
  ps5: '🎮',
  switch: '🕹️',
  xbox: '🎯',
  billiard: '🎱',
  pc: '💻',
  other: '📺',
};

export const STATUS_COLORS: Record<string, string> = {
  available: 'bg-green-100 text-green-800 border-green-300',
  active: 'bg-red-100 text-red-800 border-red-300',
  paused: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  maintenance: 'bg-gray-100 text-gray-800 border-gray-300',
  offline: 'bg-gray-100 text-gray-500 border-gray-200',
};

export const STATUS_LABELS: Record<string, string> = {
  available: '空闲',
  active: '使用中',
  paused: '已暂停',
  maintenance: '维护中',
  offline: '离线',
  pending: '待激活',
  completed: '已完成',
  cancelled: '已取消',
};
