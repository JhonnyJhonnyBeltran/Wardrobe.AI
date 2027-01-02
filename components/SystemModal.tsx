'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import Button from './Button';
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock';

export default function SystemModal() {
    const { modal, closeModal } = useUiStore();
    
    // Add scroll lock
    useBodyScrollLock(!!modal);

    const getIcon = (type?: string) => {
        switch (type) {
            case 'success':
                return <CheckCircle2 className="w-12 h-12 text-[var(--brand-pink)]" />;
            case 'error':
                return <AlertCircle className="w-12 h-12 text-[var(--brand-pink)]" />;
            case 'warning':
            case 'confirm':
                return <AlertTriangle className="w-12 h-12 text-[var(--brand-pink)]" />;
            default:
                return <Info className="w-12 h-12 text-[var(--brand-pink)]" />;
        }
    };

    const handleConfirm = () => {
        if (modal?.onConfirm) modal.onConfirm();
        closeModal();
    };

    const handleCancel = () => {
        if (modal?.onCancel) modal.onCancel();
        closeModal();
    };

    return (
        <AnimatePresence>
            {modal && (
                <motion.div
                    key="system-modal-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.16 }}
                    className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
                    onClick={handleCancel}
                >
                    <motion.div
                        key="system-modal-card"
                        initial={{ opacity: 0, scale: 0.92, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94, y: 6, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
                        transition={{ type: 'spring', damping: 28, stiffness: 420 }}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-[var(--background)] border border-[var(--border-color)] w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl"
                    >
                        <div className="p-6 flex flex-col items-center text-center">
                            <div className="mb-4 p-3 rounded-full bg-[var(--background-secondary)] shadow-sm">
                                {getIcon(modal.type)}
                            </div>

                            <h3 className="text-xl font-bold text-[var(--foreground)] mb-2">
                                {modal.title}
                            </h3>

                            <p className="text-[var(--foreground-secondary)] text-sm mb-6 leading-relaxed">
                                {modal.message}
                            </p>

                            <div className="grid grid-cols-2 gap-3 w-full">
                                {(modal.type === 'confirm' || modal.onCancel) && (
                                    <Button
                                        variant="secondary"
                                        onClick={handleCancel}
                                        className="w-full"
                                    >
                                        {modal.cancelText || 'Cancelar'}
                                    </Button>
                                )}

                                <Button
                                    variant={modal.confirmVariant || 'primary'}
                                    onClick={handleConfirm}
                                    className={modal.type !== 'confirm' && !modal.onCancel ? "col-span-2 w-full" : "w-full"}
                                >
                                    {modal.confirmText || 'Aceptar'}
                                </Button>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
