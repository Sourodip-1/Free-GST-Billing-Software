# Development log

## 2025-12-11
- Validation messages rewritten to say what to fix, not just that something is wrong.

## 2025-12-22
- Session token expires after 8 hours; refresh on activity rather than on a timer.

## 2026-01-06
- Sales export includes invoice no, date, party, taxable value, tax, total.

## 2026-01-16
- Kept the state code table next to the tax logic instead of in the UI layer.

## 2026-02-03
- Credit notes reference the original invoice number and carry a negative total.

## 2026-02-05
- Bulk item import expects CSV with code, name, HSN, rate, unit.

## 2026-02-19
- GSTR-1 summary and the monthly sales register are still to do.

## 2026-02-26
- Seeded a couple of sample parties and items so the billing flow can be exercised.

## 2026-03-03
- Amounts are stored as integers in paise to avoid float drift in totals.

## 2026-03-04
- Invoice numbers must stay contiguous per financial year; reset on 1 April.

## 2026-03-11
- GSTIN is 15 chars: 2 state + 10 PAN + 1 entity + 1 checksum + Z.

## 2026-03-19
- HSN codes are 4/6/8 digits; validation needs to accept all three lengths.

## 2026-03-25
- Intra-state invoices split the tax evenly, inter-state goes to IGST. Written down so it stops getting re-derived.

## 2026-04-17
- Rounding drift showed up when the taxable value ends in .005; noted the fix direction.

## 2026-04-28
- Units are free text for now; normalising them is on the list.

## 2026-04-29
- Customer needs GSTIN, state code and billing address to generate a valid invoice.

## 2026-05-04
- A4 margins were clipping the footer on multi-page invoices.

## 2026-05-07
- Column widths for item name and amount adjusted for long product names.

## 2026-05-14
- Line discount applies before tax, invoice discount after. Documented the order.

## 2026-05-20
- Nightly copy of the sqlite file, rotated weekly, kept outside the app directory.

## 2026-05-26
- Re-checked the invoice list when the rate changes mid-year.

## 2026-05-27
- Clarified behaviour of the tax summary on a second edit of the same draft.

## 2026-06-04
- Walked through the login flow when the financial year rolls over.

## 2026-06-08
- Straightened out the item master after a state change mid-invoice.

## 2026-06-12
- Straightened out the discount handling with a zero-rated item.

## 2026-06-24
- Reviewed edge cases in the login flow for very long product names.

## 2026-06-25
- Reviewed edge cases in the item master on a second edit of the same draft.

## 2026-06-29
- Walked through the number series with more than fifty line items.

## 2026-06-30
- Walked through the invoice list when the party has no GSTIN yet.

## 2026-07-02
- Re-checked the sales report with more than fifty line items.

## 2026-07-03
- Re-checked the export on a second edit of the same draft.

## 2026-07-06
- Tidied up the print view when the financial year rolls over.

## 2026-07-09
- Noted rough edges in the sales report with unicode party names.

## 2026-07-27
- Re-checked the item master with a zero-rated item.

## 2026-07-29
- Tidied up the settings screen after a state change mid-invoice.

## 2026-07-31
- Tidied up the discount handling when the party has no GSTIN yet.

## 2026-08-11
- Noted rough edges in the item master with a zero-rated item.

## 2026-08-17
- Straightened out the print view with more than fifty line items.

## 2026-08-20
- Straightened out the party master for very long product names.

## 2026-08-24
- Documented the invoice list after a state change mid-invoice.

## 2026-09-08
- Tidied up the tax summary with unicode party names.

## 2026-09-10
- Reviewed edge cases in the party master after a state change mid-invoice.

## 2026-09-14
- Reviewed edge cases in the discount handling on a second edit of the same draft.

## 2026-09-16
- Tidied up the number series for very long product names.

## 2026-09-21
- Noted rough edges in the sales report after a state change mid-invoice.

## 2026-09-25
- Walked through the party master when the party has no GSTIN yet.

## 2026-09-30
- Reviewed edge cases in the invoice list for a credit note against an old invoice.

## 2026-10-05
- Re-checked the settings screen with more than fifty line items.

## 2026-10-12
- Tidied up the tax summary on a slow connection.

## 2026-10-14
- Clarified behaviour of the tax summary after a state change mid-invoice.

## 2026-10-22
- Documented the discount handling when the rate changes mid-year.

## 2026-10-23
- Clarified behaviour of the settings screen when the party has no GSTIN yet.

## 2026-10-27
- Straightened out the item master for a credit note against an old invoice.

## 2026-11-04
- Walked through the discount handling for a credit note against an old invoice.

## 2026-11-05
- Straightened out the party master when the party has no GSTIN yet.

## 2026-11-13
- Noted rough edges in the bulk import with a zero-rated item.

## 2026-11-19
- Clarified behaviour of the login flow with unicode party names.

## 2026-11-20
- Tidied up the bulk import for a credit note against an old invoice.

## 2026-12-02
- Tidied up the login flow after a state change mid-invoice.

## 2026-12-03
- Re-checked the bulk import with a zero-rated item.
