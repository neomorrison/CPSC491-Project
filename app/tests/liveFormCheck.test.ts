import { describe, expect, it } from 'vitest';
import {
  formCheckAppUrl,
  formCheckPageUrl,
  originOf,
  readFormCheckMessage,
  staysInFormCheck,
} from '../src/lib/liveFormCheck';

const PAGE = 'https://neomorrison.github.io/CPSC491-Project/form-check/pushup.html';

describe('form check address', () => {
  it('is the published page when nothing is set', () => {
    expect(formCheckPageUrl('')).toBe(PAGE);
    expect(formCheckPageUrl('  ')).toBe(PAGE);
    expect(formCheckAppUrl('')).toBe(`${PAGE}?app=1`);
  });

  it('can point at a copy on your own computer', () => {
    expect(formCheckPageUrl('http://localhost:8123/pushup.html')).toBe('http://localhost:8123/pushup.html');
    expect(formCheckAppUrl(' http://localhost:8123/pushup.html ')).toBe('http://localhost:8123/pushup.html?app=1');
  });

  it('keeps what is already in the address', () => {
    expect(formCheckAppUrl('http://localhost:8123/pushup.html?demo=side')).toBe('http://localhost:8123/pushup.html?demo=side&app=1');
    expect(formCheckAppUrl('http://localhost:8123/pushup.html#top')).toBe('http://localhost:8123/pushup.html?app=1');
  });
});

describe('originOf', () => {
  it('gives the site without the path', () => {
    expect(originOf(PAGE)).toBe('https://neomorrison.github.io');
    expect(originOf('http://localhost:8123/pushup.html?app=1')).toBe('http://localhost:8123');
    expect(originOf('not a url')).toBe('');
  });
});

describe('staysInFormCheck', () => {
  it('allows the page and its own files', () => {
    expect(staysInFormCheck(`${PAGE}?app=1`, PAGE)).toBe(true);
    expect(staysInFormCheck('https://neomorrison.github.io/CPSC491-Project/form-check/cues/side-depth.png', PAGE)).toBe(true);
    expect(staysInFormCheck('about:blank', PAGE)).toBe(true);
  });

  it('sends everything else to the browser', () => {
    expect(staysInFormCheck('https://neomorrison.github.io/CPSC491-Project/', PAGE)).toBe(false);
    expect(staysInFormCheck('https://neomorrison.github.io/CPSC491-Project/form-check/../', PAGE)).toBe(false);
    expect(staysInFormCheck('https://neomorrison.github.io.example.com/CPSC491-Project/form-check/', PAGE)).toBe(false);
    expect(staysInFormCheck('https://example.com/', PAGE)).toBe(false);
  });
});

describe('readFormCheckMessage', () => {
  it('reads what the page says', () => {
    expect(readFormCheckMessage('{"from":"form-check","type":"ready"}')).toBe('ready');
    expect(readFormCheckMessage('{"from":"form-check","type":"camera-problem"}')).toBe('camera-problem');
  });

  it('ignores anything else', () => {
    expect(readFormCheckMessage('{"from":"form-check","type":"surprise"}')).toBeNull();
    expect(readFormCheckMessage('{"type":"ready"}')).toBeNull();
    expect(readFormCheckMessage('hello')).toBeNull();
    expect(readFormCheckMessage('null')).toBeNull();
    expect(readFormCheckMessage({ from: 'form-check', type: 'ready' })).toBeNull();
  });
});
