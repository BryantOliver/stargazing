/** Switches the palette, including the browser's own bar around the page. */
export function applyLight(red: boolean): void {
  document.documentElement.dataset.light = red ? 'red' : 'normal';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', red ? '#050000' : '#0a0d12');
}
