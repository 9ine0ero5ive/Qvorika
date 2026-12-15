const english: Record<string, string> = document.documentElement.lang === 'en' ? (await import('./en')).default : {};

const fragments = /[А-Яа-яЁё][^<>"'=\r\n]*/gu;

function translate(value: string, language: string) {
  if (language !== 'en' || typeof value !== 'string') return value;
  return value.replace(fragments, (fragment) => {
    const phrase = fragment.trimEnd();
    return (english[phrase] ?? phrase) + fragment.slice(phrase.length);
  });
}

export const t = (value: string) => translate(value, document.documentElement.lang);
