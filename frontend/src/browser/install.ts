const standalone = matchMedia('(display-mode: standalone)');
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferredPrompt: InstallPromptEvent | undefined;
let installed = false;
let refresh = () => {};

window.addEventListener('beforeinstallprompt', (event) => {
  if (!('prompt' in event) || typeof event.prompt !== 'function') return;
  event.preventDefault();
  deferredPrompt = event as InstallPromptEvent;
  refresh();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  deferredPrompt = undefined;
  refresh();
});
standalone.addEventListener('change', () => refresh());

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
}

export function enableInstallation(container: HTMLElement) {
  const button = container.querySelector('button');
  const help = container.querySelector<HTMLElement>('#install-help');
  if (!button || !help) return;
  refresh = () => {
    container.hidden = installed || standalone.matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true || (!deferredPrompt && !ios);
    if (ios && !deferredPrompt) {
      button.setAttribute('aria-controls', help.id);
      button.setAttribute('aria-expanded', String(!help.hidden));
    }
  };
  button.onclick = async () => {
    if (!deferredPrompt) {
      help.hidden = !help.hidden;
      button.setAttribute('aria-expanded', String(!help.hidden));
      return;
    }
    const prompt = deferredPrompt;
    deferredPrompt = undefined;
    button.disabled = true;
    try {
      const { outcome } = await prompt.prompt();
      installed ||= outcome === 'accepted';
    } catch {
      // The browser may dismiss the dialog before a choice is made.
    } finally {
      button.disabled = false;
      refresh();
    }
  };
  refresh();
}
