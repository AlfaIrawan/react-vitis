# Vitis Document & Knowledge Management

The protected shell lazy-loads `/document-knowledge-management`; use Modules on desktop or mobile. This release provides the reference navigation groups, repository presentation, filters, columns, pagination, document metadata drawer and the disconnected states of the related DKM sections. It does not enable any shared backend.

## AWS Dev integration boundary

- Keep the existing Vitis login client `vitis-spa` and Vitis workspace membership selector. Repository reads require a workspace from the active Vitis memberships, compare the response scope against that selection, and use only the same-origin Laurus path `/api/document-knowledge/v1/documents`.
- `VITE_VITIS_DKM_READ_ENABLED=false` in AWS Dev. Do not turn it on before a separate approval and proof of server-side Vitis audience, application, and document-workspace authorization. A scoped UI is not a substitute for backend authorization.
- The KB relative path is reserved in config but not called. Folder mutations, uploads, file viewing, version and activity feeds, KB, sharing, and other writes remain unavailable. No demo data is provided.

## Jarvis gate and acceptance

From Jarvis's computer run `npm ci`, `npm run typecheck`, `npm run build:awsdev`. Compare the deployed exact SHA with the full DKM reference at 1280 px and 390×844: launcher → module, navigation rail/drawer, chips, toolbar/KPIs, no horizontal page overflow, the Repository banner, Home, and the drop area. Use isolated synthetic fixtures for the explicit configured read path, paging, empty result, timeout/error, workspace switch, mismatched workspace response rejection, and details drawer, without enabling the flag in AWS Dev. Report fixture versus hosted outcomes independently.
