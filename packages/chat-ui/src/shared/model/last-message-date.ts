// Date of the last message of a conversation, as the conversations page shows it: "today 10:42", "yesterday 17:05",
// then the day ("Oct 12"), with the year outside the current year. Days are counted in local time.
import i18n from 'i18next';

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export function lastMessageLabel(updatedAt: string, now: Date): string {
    // Built at call time: the language is only known once the texts are read.
    const language = i18n.resolvedLanguage;
    const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' });
    const date = new Date(updatedAt);
    const today = startOfDay(now);
    if (startOfDay(date) === today) return i18n.t('conversations.today', { time: time.format(date) });
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
    if (startOfDay(date) === yesterday) return i18n.t('conversations.yesterday', { time: time.format(date) });
    const withYear = date.getFullYear() !== now.getFullYear();
    return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) }).format(date);
}
