if (typeof globalThis.location === 'undefined') {
  Object.defineProperty(globalThis, 'location', {
    value: { search: '', href: 'http://localhost/' },
    writable: true,
    configurable: true,
  });
}
