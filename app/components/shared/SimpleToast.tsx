'use client';

import { X, Info, CheckCircle, AlertCircle } from 'lucide-react';
import { useEffect } from 'react';

type SimpleToastVariant = 'info' | 'success' | 'error';

interface SimpleToastProps {
  message: string;
  onClose: () => void;
  isOpen: boolean;
  variant?: SimpleToastVariant;
}

const VARIANT_STYLES: Record<SimpleToastVariant, {
  box: string;
  iconWrap: string;
  icon: string;
  text: string;
  close: string;
}> = {
  info: {
    box: 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/90',
    iconWrap: 'bg-blue-100 dark:bg-blue-900',
    icon: 'text-blue-600 dark:text-blue-400',
    text: 'text-blue-900 dark:text-blue-100',
    close: 'text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900',
  },
  success: {
    box: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/90',
    iconWrap: 'bg-emerald-100 dark:bg-emerald-900',
    icon: 'text-emerald-600 dark:text-emerald-400',
    text: 'text-emerald-900 dark:text-emerald-100',
    close: 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900',
  },
  error: {
    box: 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/90',
    iconWrap: 'bg-red-100 dark:bg-red-900',
    icon: 'text-red-600 dark:text-red-400',
    text: 'text-red-900 dark:text-red-100',
    close: 'text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900',
  },
};

export function SimpleToast({ message, onClose, isOpen, variant = 'info' }: SimpleToastProps) {
  const styles = VARIANT_STYLES[variant];
  const Icon = variant === 'success' ? CheckCircle : variant === 'error' ? AlertCircle : Info;
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        onClose();
      }, 3000);
      
      return () => clearTimeout(timer);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed top-4 right-4 z-50 animate-in slide-in-from-top-5 fade-in duration-300">
      <div
        role={variant === 'error' ? 'alert' : 'status'}
        className={`rounded-2xl border ${styles.box} shadow-2xl max-w-md backdrop-blur-sm`}
      >
        <div className="p-4">
          <div className="flex items-start gap-3">
            <div className={`rounded-full ${styles.iconWrap} p-2`}>
              <Icon className={`h-5 w-5 ${styles.icon}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-medium ${styles.text}`}>
                {message}
              </p>
            </div>
            <button
              onClick={onClose}
              className={`rounded-full p-1 ${styles.close} transition-colors`}
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
