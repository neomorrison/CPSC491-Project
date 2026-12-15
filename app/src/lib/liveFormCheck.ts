// The live push-up form check is a web page (camera-form-check/pushup.html) that is published next
// to the web app. The app shows it inside its own screen, on the phone and on the web.

const DEFAULT_URL = 'https://neomorrison.github.io/CPSC491-Project/form-check/pushup.html';

// Set EXPO_PUBLIC_FORM_CHECK_URL to try a copy on your own computer.
// Expo only fills in the value when it is written out exactly like this.
const SET_URL = process.env.EXPO_PUBLIC_FORM_CHECK_URL;

// The page on its own, with its own header and a way back. For opening in a browser.
export function formCheckPageUrl(url: string | undefined = SET_URL): string {
  return url?.trim() || DEFAULT_URL;
}

// The same page for inside the app: ?app=1 tells it to leave out its own header.
export function formCheckAppUrl(url: string | undefined = SET_URL): string {
  const page = formCheckPageUrl(url).split('#')[0];
  return page + (page.includes('?') ? '&' : '?') + 'app=1';
}

// https://site.com/form-check/pushup.html?x=1 gives https://site.com
export function originOf(url: string): string {
  return /^https?:\/\/[^/?#]+/i.exec(url)?.[0] ?? '';
}

// True for the page itself and the files next to it. Anything else is opened in the browser, so
// the camera is only ever given to our own page.
export function staysInFormCheck(target: string, url: string = formCheckPageUrl()): boolean {
  if (target === 'about:blank') return true;
  const folder = url.split(/[?#]/)[0].replace(/[^/]*$/, '');
  return target.startsWith(folder) && !target.includes('..');
}

export type FormCheckMessage = 'ready' | 'camera-on' | 'camera-problem';

// What the page says about itself. Null for anything that isn't from the form check.
export function readFormCheckMessage(data: unknown): FormCheckMessage | null {
  if (typeof data !== 'string') return null;
  try {
    const message = JSON.parse(data);
    if (message?.from !== 'form-check') return null;
    return ['ready', 'camera-on', 'camera-problem'].includes(message.type) ? message.type : null;
  } catch {
    return null;
  }
}
