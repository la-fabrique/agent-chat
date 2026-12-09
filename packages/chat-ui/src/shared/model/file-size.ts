// Size of a file as the chat shows it: "182 KB", "1.2 MB", in the chat's language.
import i18n from 'i18next';

export function fileSizeLabel(bytes: number): string {
    const [value, unit] = bytes < 1024 * 1024 ? [Math.max(1, Math.round(bytes / 1024)), 'kilobyte'] : [bytes / (1024 * 1024), 'megabyte'];
    return new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'unit', unit, maximumFractionDigits: 1 }).format(value);
}
