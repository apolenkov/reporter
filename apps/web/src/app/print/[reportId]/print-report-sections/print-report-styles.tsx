import type { JSX } from "react";
const PRINT_STYLES = `
            @media print {
              html, body { margin: 0; padding: 0; background: #fff; }
              body nav, body .no-print { display: none; }
              .page-break-before { page-break-before: always; }
              .print-section-heading, .print-entity-header, h4 {
                break-after: avoid-page;
                page-break-after: avoid;
              }
              .print-entity-header {
                break-inside: avoid;
                page-break-inside: avoid;
              }
              .print-table-caption {
                break-after: avoid-page;
                page-break-after: avoid;
              }
              /* The caption and the headings above keep the start of the table
                 on their page; the table itself may span pages while every
                 row stays whole and the head repeats on each page. */
              table { break-inside: auto; page-break-inside: auto; }
              thead { display: table-header-group; }
              tr { break-inside: avoid; page-break-inside: avoid; }
            }
            @page {
              size: A4;
              margin: 15mm;
            }
          `;

export function PrintReportStyles(): JSX.Element {
  return <style>{PRINT_STYLES}</style>;
}
