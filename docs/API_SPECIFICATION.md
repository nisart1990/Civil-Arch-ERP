# API Specification (`API_SPECIFICATION.md`)

## 1. API Design Principles

- **Protocol & Versioning:** RESTful JSON over HTTPS, prefixed with `/api/v1`.
- **Documentation:** Auto-generated OpenAPI 3.1 (Swagger) served at `/api/docs`.
- **Authentication:** Bearer JWT (`Authorization: Bearer <token>`) with `X-Company-Id` context validation.
- **Pagination & Filtering:** Cursor or page-based pagination (`?page=1&limit=25&sort=-createdAt&search=...`).
- **Real-Time Events:** Socket.IO namespace `/ws` authenticated via JWT for live notifications, DPR updates, and AI job progress.

---

## 2. Standard Response Envelope

### Success
```json
{
  "success": true,
  "data": { "id": "uuid", "name": "Metro Tower Phase II" },
  "meta": { "page": 1, "limit": 25, "total": 140 },
  "correlationId": "req_9f82a1b"
}
```

### Error (RFC 7807-inspired)
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN_PROJECT_ACCESS",
    "message": "User does not have boq:item:approve permission on this project.",
    "details": []
  },
  "correlationId": "req_9f82a1b"
}
```

---

## 3. Core Endpoint Groups (Phase 01 & Planned)

| Domain | Base Path | Key Endpoints |
|---|---|---|
| **Health** | `/api/v1/health` | `GET /live`, `GET /ready` |
| **Auth & Session** | `/api/v1/auth` | `POST /login`, `POST /refresh`, `POST /logout`, `GET /me` |
| **Tenants & RBAC** | `/api/v1/admin` | `GET/POST /roles`, `PATCH /roles/:id/permissions`, `GET/POST /users` |
| **Projects** | `/api/v1/projects` | `GET/POST /`, `GET/PATCH /:id`, `GET/POST /:id/members` |
| **Workflows** | `/api/v1/workflows` | `GET /pending-approvals`, `POST /:instanceId/action` (approve/reject) |
| **Documents (DMS)** | `/api/v1/documents` | `POST /presign-upload`, `POST /`, `GET /:id/download-url` |
| **Notifications** | `/api/v1/notifications` | `GET /`, `PATCH /:id/read`, `POST /mark-all-read` |
| **Search** | `/api/v1/search` | `GET /?q=...` (Global search across projects, drawings, BOQ, vendors) |
| **Business Modules (Phases 02–06)** | `/api/v1/{crm,boq,drawings,bim,site,procurement,inventory,finance,gst,hr,qa,safety,ai,bi}` | Modular REST resources per domain |
