# Howell Internal Service Desk Portal — Phase 1

## Goal
Replace the placeholder home page with an interactive service desk portal that demonstrates Howell’s employee, agent, manager, and administrator workflows using realistic demo data.

## Build
- Create a role-aware application shell with Howell branding, sidebar navigation, search, notification center, and a demo persona selector. Demo staff profiles include names, departments, and roles.
- Build the employee dashboard and ticket creation flow, with domain-dependent request types, required-field validation, Normal priority by default, and a success state showing the generated ticket ID.
- Build ticket queues with search, filters, sorting, priority and SLA indicators, plus ticket detail pages with status changes, assignment, public comments, internal notes, resolution details, and an activity timeline.
- Add role-specific operational dashboards for support agents and managers, including workload, priority, status, SLA, and overdue views; add reports with date/filter controls and CSV export.
- Add administrator screens for managing demo departments, request types, teams, users, SLA values, and workflow settings. Changes update the demo experience during the session.
- Seed the demo experience with staff across the listed roles and departments and at least 30 tickets covering the statuses, priorities, SLA outcomes, escalations, and reminders in the brief.
- Use Howell’s restrained orange / black enterprise visual direction with semantic color tokens, responsive layouts, and clear status and priority treatments.

## Technical approach
- Keep this phase frontend-only with session-local demo state; do not add real authentication, database tables, storage, email delivery, or scheduled automation.
- Structure the demo data and actions so the later Lovable Cloud phase can replace the demo source without changing the main screens. Staff profile details and role data are included in demo records; role checks in this phase are illustrative only.
- Use the existing TanStack Start file-based routing and installed component, chart, and icon libraries. Give every content route its own app-specific page metadata.
- Add focused tests for stated workflow rules, including Normal as the default priority and the initial response/resolution SLA values; verify the main demo navigation and ticket creation flow.

## Not included in this phase
Real sign-in, persistent multi-user data, enforced permissions, live notifications, email, background SLA/reminder jobs, and production reporting are deferred to the later backend phases described in the brief.