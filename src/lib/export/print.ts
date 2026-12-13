/** PDF export uses the browser's print dialog ("Save as PDF"). No data leaves the browser. */
export const printNow = () => window.print();

/** Inline @media print rules; render inside a <style> tag on pages that offer printing. */
export const PRINT_CSS = `
@media print {
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; color: #000 !important; }
  body::before { display: none !important; }
  nav, .no-print, div:has(> #m-nav) { display: none !important; }
  .h-dvh { height: auto !important; display: block !important; }
  main { overflow: visible !important; padding: 0 !important; }
  .print-area, .print-area * { color: #000 !important; background: transparent !important; border-color: #999 !important; box-shadow: none !important; }
  .print-area h2 { break-after: avoid; }
  .print-area section { break-inside: avoid; }
  .print-area a { text-decoration: none; }
  @page { margin: 14mm; }
}
`;
