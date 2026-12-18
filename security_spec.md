# Security Specification — SheetLens Excel Library

## 1. Data Invariants
1. Every `Workbook` document at `/workbooks/{workbookId}` MUST belong to an authenticated, email-verified user (`ownerId == request.auth.uid`).
2. `ownerId` and `createdAt` are immutable after document creation. `createdAt` and `updatedAt` MUST equal `request.time`.
3. Every `WorkbookSheet` at `/workbooks/{workbookId}/sheets/{sheetId}` and `WorkbookMessage` at `/workbooks/{workbookId}/messages/{messageId}` MUST reference an existing parent `Workbook` owned by `request.auth.uid` (verified via Master Gate `get()`).
4. All IDs (`workbookId`, `sheetId`, `messageId`, `ownerId`) MUST be <= 128 chars and match `^[a-zA-Z0-9_\-]+$`.
5. All strings and arrays MUST have strict upper `.size()` bounds to prevent resource exhaustion ("Denial of Wallet").
6. Updates to `Workbook` and `WorkbookSheet` MUST use action-specific `affectedKeys().hasOnly(...)` allowlists wrapped by `isValidWorkbook` / `isValidWorkbookSheet`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Creating `/workbooks/wb_1` with `request.auth == null`.
2. **Owner Spoofing**: Creating `/workbooks/wb_1` with `ownerId: "victim_uid"` while signed in as `attacker_uid`.
3. **Unverified Email Write**: Creating `/workbooks/wb_1` with `request.auth.token.email_verified == false`.
4. **Shadow Field Injection**: Creating `/workbooks/wb_1` with extra field `isAdmin: true` or `quotaBypass: true`.
5. **Owner Transfer on Update**: Updating `/workbooks/wb_1` to change `ownerId` from `userA` to `userB`.
6. **Timestamp Forgery**: Creating `/workbooks/wb_1` with backdated `createdAt` != `request.time`.
7. **ID Poisoning**: Creating `/workbooks/invalid$id..` or a 500-character document ID.
8. **Blanket List Scraping**: Listing `/workbooks` without `where('ownerId', '==', auth.uid)`.
9. **Orphaned Sheet Creation**: Creating `/workbooks/nonexistent_wb/sheets/s0` where parent workbook does not exist.
10. **Cross-Tenant Sheet Hijack**: Creating `/workbooks/victim_wb/sheets/s0` as `attacker_uid` even if `ownerId` in payload is set to `attacker_uid`.
11. **Value Poisoning on Update**: Updating `/workbooks/wb_1` with `affectedKeys` = `['fileName', 'updatedAt']` where `fileName` is a boolean or > 255 characters.
12. **Message Role Forgery / Oversized Payload**: Creating `/workbooks/wb_1/messages/m1` with `role: "system"` or `content` > 16000 characters.
