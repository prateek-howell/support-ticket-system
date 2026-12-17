# Modular Helpdesk Pages

Copy this folder into your frontend source tree, for example:

`frontend/src/pages/helpdesk/`

Each page has its own file. Shared dropdown values are in `constants.ts`.
`index.ts` re-exports all page components.

Update route imports to use:

```ts
import {
  DashboardPage,
  TicketsPage,
  NewTicketPage,
  TicketDetailPage,
  ReportsPage,
  TeamPage,
  SettingsPage,
} from "@/pages/helpdesk";
```

If your current route file imports these page components from the old combined file,
change only that import path to `@/pages/helpdesk`. Keep the route definitions and
component usage unchanged.

The existing source's UI and page logic are preserved. This is a structural split only;
it does not yet connect Create Request to the PostgreSQL request-types API.
