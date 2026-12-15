// Cached HTML can still reference an entry module from a retired deployment.
const retryKey = 'qvorika:reload:' + new URL(import.meta.url).pathname;
let reloaded = true;
try {
    reloaded = sessionStorage.getItem(retryKey) === '1';
    if (!reloaded)
        sessionStorage.setItem(retryKey, '1');
}
catch {
    reloaded = true;
}
if (!reloaded) {
    location.reload();
}
else {
    const message = document.createElement('p');
    message.textContent = document.documentElement.lang === 'en'
        ? 'The site has been updated. Refresh the page to continue.'
        : 'Сайт обновился. Обновите страницу, чтобы продолжить.';
    (document.getElementById('root') || document.body).append(message);
}
export {};
