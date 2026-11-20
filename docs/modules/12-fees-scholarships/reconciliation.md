# Payment and reconciliation decisions

- Assess immutable invoice line amounts, policy version and currency. A posted correction creates an adjustment.
- Capture the gateway merchant transaction reference. Check signature and callback freshness using the provider’s official integration, then confirm status and match order, amount, currency and tenant. Store sensitive raw evidence only where allowed.
- Enforce uniqueness on provider event ID and on the intended authorization or capture reference. Allocate under the invoice transaction and generate the receipt number once.
- Send payment allocation and invoice issued events to Finance. Reconcile processor settlements against invoice totals, posted journals, chargebacks and refunds. Investigate mismatched items before period close.

Fee amount, schedule, instalments, waivers and whether payment gates enrolment or examination are institution decisions. Store them as approved effective versions.
