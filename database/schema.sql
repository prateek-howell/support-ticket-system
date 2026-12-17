BEGIN;



-- ------------------------------------------------------------
-- 1. DEPARTMENTS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.departments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 2. TEAMS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.teams (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    department_id INTEGER
        REFERENCES public.departments(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (department_id, name)
);

-- ------------------------------------------------------------
-- 3. USERS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT,
    phone VARCHAR(30),
    department_id INTEGER
        REFERENCES public.departments(id) ON DELETE SET NULL,
    team_id INTEGER
        REFERENCES public.teams(id) ON DELETE SET NULL,
    reporting_manager_id INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,
    designation VARCHAR(150),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 4. ROLES
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 5. PERMISSIONS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.permissions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    code VARCHAR(150) NOT NULL UNIQUE,
    module VARCHAR(100),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 6. USER ROLE ASSIGNMENTS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_roles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    role_id INTEGER NOT NULL
        REFERENCES public.roles(id) ON DELETE CASCADE,
    assigned_by INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, role_id)
);

-- ------------------------------------------------------------
-- 7. ROLE PERMISSIONS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.role_permissions (
    id SERIAL PRIMARY KEY,
    role_id INTEGER NOT NULL
        REFERENCES public.roles(id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL
        REFERENCES public.permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (role_id, permission_id)
);

-- ------------------------------------------------------------
-- 8. TEAM MEMBERS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.team_members (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL
        REFERENCES public.teams(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (team_id, user_id)
);

-- ------------------------------------------------------------
-- 9. REQUEST TYPES
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.request_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    team_id INTEGER NOT NULL
        REFERENCES public.teams(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (team_id, name)
);

-- ------------------------------------------------------------
-- 10. TICKETS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tickets (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,

    -- Request form fields
    title VARCHAR(120) NOT NULL,
    team_id INTEGER NOT NULL
        REFERENCES public.teams(id) ON DELETE RESTRICT,
    request_type_id INTEGER NOT NULL
        REFERENCES public.request_types(id) ON DELETE RESTRICT,
    priority VARCHAR(50) NOT NULL,
    impact VARCHAR(50) NOT NULL,
    urgency VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255) NOT NULL,

    -- Requester and assignment
    requester_id INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Open',
    assigned_to INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,

    -- SLA tracking
    response_deadline TIMESTAMPTZ,
    resolution_deadline TIMESTAMPTZ,
    first_response_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ticket number is generated by the application from the ticket ID:
-- TKT- + the ID left-padded to six digits (example: TKT-000009).
-- It is not stored as a separate column.

-- ------------------------------------------------------------
-- 11. TICKET COMMENTS / CONVERSATION
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.ticket_comments (
    id SERIAL PRIMARY KEY,
    ticket_id INTEGER NOT NULL
        REFERENCES public.tickets(id) ON DELETE CASCADE,
    author_id INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,
    message TEXT NOT NULL,
    visibility VARCHAR(20) NOT NULL DEFAULT 'public',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_comment_visibility
        CHECK (visibility IN ('public', 'internal')),
    CONSTRAINT non_empty_comment
        CHECK (LENGTH(TRIM(message)) > 0)
);

-- ------------------------------------------------------------
-- 12. TICKET ACTIVITY HISTORY
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.ticket_activity (
    id SERIAL PRIMARY KEY,
    ticket_id INTEGER NOT NULL
        REFERENCES public.tickets(id) ON DELETE CASCADE,
    actor_id INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 13. SLA POLICIES
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sla_policies (
    id SERIAL PRIMARY KEY,
    priority VARCHAR(20) NOT NULL UNIQUE,
    response_target VARCHAR(100) NOT NULL,
    resolution_target VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_sla_priority
        CHECK (priority IN ('Low', 'Normal', 'High', 'Critical'))
);

INSERT INTO public.sla_policies
    (priority, response_target, resolution_target)
VALUES
    ('Low', '8 Business Hours', '3 Business Days'),
    ('Normal', '4 Business Hours', '2 Business Days'),
    ('High', '1 Business Hour', '8 Business Hours'),
    ('Critical', '15 Minutes', '4 Business Hours')
ON CONFLICT (priority) DO NOTHING;

-- ------------------------------------------------------------
-- 14. GLOBAL HELPDESK SETTINGS
-- ------------------------------------------------------------
-- The former workflow-reminder settings
-- (escalation_after_hours and reminder_intervals) are not part
-- of the current SLA-warning settings model.
--
-- Warning values are stored in SECONDS, keyed by ticket priority.
-- Current confirmed values:
-- Low / Normal / High = 1800 seconds; Critical = 600 seconds.

CREATE TABLE IF NOT EXISTS public.helpdesk_settings (
    id SMALLINT PRIMARY KEY DEFAULT 1,

    notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    response_sla_warning_seconds JSONB NOT NULL
        DEFAULT '{"Low":1800,"Normal":1800,"High":1800,"Critical":600}'::jsonb,

    resolution_sla_warning_seconds JSONB NOT NULL
        DEFAULT '{"Low":1800,"Normal":1800,"High":1800,"Critical":600}'::jsonb,

    response_sla_breach_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    resolution_sla_breach_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT single_settings_record CHECK (id = 1),
    CONSTRAINT response_warning_values_are_object
        CHECK (jsonb_typeof(response_sla_warning_seconds) = 'object'),
    CONSTRAINT resolution_warning_values_are_object
        CHECK (jsonb_typeof(resolution_sla_warning_seconds) = 'object')
);

INSERT INTO public.helpdesk_settings (
    id,
    response_sla_warning_seconds,
    resolution_sla_warning_seconds
)
VALUES (
    1,
    '{"Low":1800,"Normal":1800,"High":1800,"Critical":600}'::jsonb,
    '{"Low":1800,"Normal":1800,"High":1800,"Critical":600}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- 15. BUSINESS CALENDARS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.business_calendars (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    timezone VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.business_calendar_working_days (
    id SERIAL PRIMARY KEY,
    calendar_id INTEGER NOT NULL
        REFERENCES public.business_calendars(id) ON DELETE CASCADE,

    -- ISO weekday: Monday = 1, Sunday = 7.
    -- NULL occurrence means every occurrence of that weekday.
    -- Saturday occurrence 1..5 allows 2nd/4th Saturdays off.
    day_of_week SMALLINT NOT NULL
        CHECK (day_of_week BETWEEN 1 AND 7),
    occurrence_in_month SMALLINT
        CHECK (occurrence_in_month BETWEEN 1 AND 5),

    is_working_day BOOLEAN NOT NULL DEFAULT TRUE,
    start_time TIME,
    end_time TIME,

    CONSTRAINT valid_business_day_hours CHECK (
        (is_working_day = TRUE
            AND start_time IS NOT NULL
            AND end_time IS NOT NULL
            AND end_time > start_time)
        OR
        (is_working_day = FALSE
            AND start_time IS NULL
            AND end_time IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS public.business_calendar_holidays (
    id SERIAL PRIMARY KEY,
    calendar_id INTEGER NOT NULL
        REFERENCES public.business_calendars(id) ON DELETE CASCADE,
    holiday_name VARCHAR(150) NOT NULL,
    holiday_date DATE NOT NULL,
    description TEXT,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (calendar_id, holiday_date)
);

-- Seed the confirmed Howell business calendar if it is not present.
INSERT INTO public.business_calendars (
    name, timezone, is_default, is_active
)
SELECT
    'Howell Standard Business Calendar',
    'Asia/Kolkata',
    TRUE,
    TRUE
WHERE NOT EXISTS (
    SELECT 1
    FROM public.business_calendars
    WHERE is_default = TRUE
);

-- Confirmed schedule:
-- Monday-Friday: 10:00-18:30
-- Saturday: 1st, 3rd and 5th occurrences working, 2nd and 4th off
-- Sunday: off
-- No lunch-break deduction.

WITH default_calendar AS (
    SELECT id
    FROM public.business_calendars
    WHERE is_default = TRUE
    ORDER BY id
    LIMIT 1
),
schedule (
    day_of_week,
    occurrence_in_month,
    is_working_day,
    start_time,
    end_time
) AS (
    VALUES
        (1::smallint, NULL::smallint, TRUE,  TIME '10:00', TIME '18:30'),
        (2::smallint, NULL::smallint, TRUE,  TIME '10:00', TIME '18:30'),
        (3::smallint, NULL::smallint, TRUE,  TIME '10:00', TIME '18:30'),
        (4::smallint, NULL::smallint, TRUE,  TIME '10:00', TIME '18:30'),
        (5::smallint, NULL::smallint, TRUE,  TIME '10:00', TIME '18:30'),
        (6::smallint, 1::smallint,    TRUE,  TIME '10:00', TIME '18:30'),
        (6::smallint, 2::smallint,    FALSE, NULL::time,   NULL::time),
        (6::smallint, 3::smallint,    TRUE,  TIME '10:00', TIME '18:30'),
        (6::smallint, 4::smallint,    FALSE, NULL::time,   NULL::time),
        (6::smallint, 5::smallint,    TRUE,  TIME '10:00', TIME '18:30'),
        (7::smallint, NULL::smallint, FALSE, NULL::time,   NULL::time)
)
INSERT INTO public.business_calendar_working_days (
    calendar_id,
    day_of_week,
    occurrence_in_month,
    is_working_day,
    start_time,
    end_time
)
SELECT
    dc.id,
    s.day_of_week,
    s.occurrence_in_month,
    s.is_working_day,
    s.start_time,
    s.end_time
FROM default_calendar dc
CROSS JOIN schedule s
WHERE NOT EXISTS (
    SELECT 1
    FROM public.business_calendar_working_days existing
    WHERE existing.calendar_id = dc.id
      AND existing.day_of_week = s.day_of_week
      AND COALESCE(existing.occurrence_in_month, 0)
          = COALESCE(s.occurrence_in_month, 0)
);

-- ------------------------------------------------------------
-- 16. NOTIFICATIONS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
    id BIGSERIAL PRIMARY KEY,
    recipient_id INTEGER NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    ticket_id INTEGER
        REFERENCES public.tickets(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- event_type is intentionally extensible. Current application
-- events include TICKET_REOPENED and SLA warning/breach events.
-- TICKET_REOPENED requires no separate table or column.

-- ------------------------------------------------------------
-- 17. INDEXES
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_departments_active
    ON public.departments(is_active);

CREATE INDEX IF NOT EXISTS idx_teams_department
    ON public.teams(department_id);

CREATE INDEX IF NOT EXISTS idx_teams_active
    ON public.teams(is_active);

CREATE INDEX IF NOT EXISTS idx_users_department
    ON public.users(department_id);

CREATE INDEX IF NOT EXISTS idx_users_team
    ON public.users(team_id);

CREATE INDEX IF NOT EXISTS idx_users_manager
    ON public.users(reporting_manager_id);

CREATE INDEX IF NOT EXISTS idx_users_active
    ON public.users(is_active);

CREATE INDEX IF NOT EXISTS idx_user_roles_user
    ON public.user_roles(user_id);

CREATE INDEX IF NOT EXISTS idx_user_roles_role
    ON public.user_roles(role_id);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role
    ON public.role_permissions(role_id);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission
    ON public.role_permissions(permission_id);

CREATE INDEX IF NOT EXISTS idx_team_members_team
    ON public.team_members(team_id);

CREATE INDEX IF NOT EXISTS idx_team_members_user
    ON public.team_members(user_id);

CREATE INDEX IF NOT EXISTS idx_request_types_team
    ON public.request_types(team_id);

CREATE INDEX IF NOT EXISTS idx_request_types_active
    ON public.request_types(is_active);

CREATE INDEX IF NOT EXISTS idx_tickets_team_id
    ON public.tickets(team_id);

CREATE INDEX IF NOT EXISTS idx_tickets_status
    ON public.tickets(status);

CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to
    ON public.tickets(assigned_to);

CREATE INDEX IF NOT EXISTS idx_tickets_created_at
    ON public.tickets(created_at);

CREATE INDEX IF NOT EXISTS idx_tickets_requester
    ON public.tickets(requester_id);

CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket
    ON public.ticket_comments(ticket_id, created_at);

CREATE INDEX IF NOT EXISTS idx_ticket_activity_ticket
    ON public.ticket_activity(ticket_id, created_at);

CREATE INDEX IF NOT EXISTS idx_ticket_activity_actor
    ON public.ticket_activity(actor_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_business_calendars_default
    ON public.business_calendars(is_default)
    WHERE is_default = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_business_calendar_schedule
    ON public.business_calendar_working_days (
        calendar_id,
        day_of_week,
        COALESCE(occurrence_in_month, 0)
    );

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
    ON public.notifications(recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_ticket
    ON public.notifications(ticket_id);

-- Prevent duplicate SLA warning/breach notifications for the
-- same ticket, recipient and event type. Reopening notifications
-- are not included because a ticket may legitimately be reopened
-- more than once.
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_sla_event
    ON public.notifications(ticket_id, recipient_id, event_type)
    WHERE event_type IN (
        'RESPONSE_SLA_APPROACHING',
        'RESOLUTION_SLA_APPROACHING',
        'RESPONSE_SLA_BREACHED',
        'RESOLUTION_SLA_BREACHED'
    );

COMMIT;

-- ============================================================
-- END OF CURRENT BASELINE SCHEMA
-- ============================================================