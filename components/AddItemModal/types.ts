/**
 * AddItemModal Types
 * Type definitions for the AddItemModal component and subcomponents
 */

import type { ClothingItem } from '@/types/clothing';

// Main modal props
export interface AddItemModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (item: Partial<ClothingItem>) => void | Promise<void | boolean>;
    initialData?: ClothingItem;
    isEditing?: boolean;
}

// Form data state
export interface ItemFormData {
    name: string;
    brand: string;
    type: string;
    color: string;
    colorHex: string;
    size: string;
    reference: string;
    fabric: string;
    season: string;
    sourceUrl: string;
}

// Dropdown with custom input props
export interface DropdownWithCustomProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: string[];
    placeholder?: string;
    customOptionLabel?: string;
}

// Custom select (value/label pairs) props
export interface SelectOption {
    value: string;
    label: string;
}

export interface CustomSelectProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: SelectOption[];
}

// Color option type
export interface ColorOption {
    name: string;
    hex: string;
}

// Image uploader props
export interface ImageUploaderProps {
    image: string | null;
    isProcessing: boolean;
    processingMessage: string;
    processingProgress?: number;
    onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onCameraCapture?: (file: File) => void;
    onRemoveImage?: () => void;
}

// Image selector (for scraped images) props
export interface ImageSelectorProps {
    images: string[];
    selectedIndex: number | null;
    isProcessing: boolean;
    processingMessage: string;
    processedImage: string | null;
    onSelectImage: (imageUrl: string, index: number) => void;
    onRotate?: (degrees: number) => void;
}

// Color picker props
export interface ColorPickerProps {
    selectedColor: string;
    selectedHex: string;
    onColorSelect: (color: { name: string; hex: string }) => void;
    onHexChange: (hex: string) => void;
}

// Form mode
export type FormMode = 'quick' | 'complete';
export type InputMethod = 'upload' | 'url';

// AI photo quality check (wrinkles / hanger detection)
export interface EnhancementCheck {
    isWrinkled: boolean;
    hasHanger: boolean;
    needsEnhancement: boolean;
}

// Batch upload item definition
export interface BatchItem {
    id: string;
    originalImage: string;
    processedImage?: string | null;
    image: string;
    selectedFile?: File | null;
    isProcessing: boolean;
    processingMessage?: string;
    progress?: number;
    formData: ItemFormData;
    enhancementCheck?: EnhancementCheck | null;
    error?: string | null;
}
