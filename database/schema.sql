BEGIN;

DROP TABLE IF EXISTS team_members CASCADE;
DROP TABLE IF EXISTS role_permissions CASCADE;
DROP TABLE IF EXISTS user_roles CASCADE;
DROP TABLE IF EXISTS permissions CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS roles CASCADE;
DROP TABLE IF EXISTS request_types CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS tickets CASCADE;

-- ------------------------------------------------------------
-- 1. DEPARTMENTS
-- ------------------------------------------------------------

CREATE TABLE departments (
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

CREATE TABLE teams (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(department_id, name)
);

-- ------------------------------------------------------------
-- 3. USERS
-- ------------------------------------------------------------

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT,
    phone VARCHAR(30),
    department_id INTEGER
        REFERENCES departments(id)
        ON DELETE SET NULL,

    team_id INTEGER
        REFERENCES teams(id)
        ON DELETE SET NULL,

    reporting_manager_id INTEGER
        REFERENCES users(id)
        ON DELETE SET NULL,

    designation VARCHAR(150),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 4. ROLES
-- ------------------------------------------------------------

CREATE TABLE roles (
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

CREATE TABLE permissions (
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

CREATE TABLE user_roles (
    id SERIAL PRIMARY KEY,

    user_id INTEGER NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    role_id INTEGER NOT NULL
        REFERENCES roles(id)
        ON DELETE CASCADE,

    assigned_by INTEGER
        REFERENCES users(id)
        ON DELETE SET NULL,

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(user_id, role_id)
);

-- ------------------------------------------------------------
-- 7. ROLE PERMISSIONS
-- ------------------------------------------------------------

CREATE TABLE role_permissions (
    id SERIAL PRIMARY KEY,

    role_id INTEGER NOT NULL
        REFERENCES roles(id)
        ON DELETE CASCADE,

    permission_id INTEGER NOT NULL
        REFERENCES permissions(id)
        ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(role_id, permission_id)
);

-- ------------------------------------------------------------
-- 8. REQUES
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS request_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,

    team_id INTEGER NOT NULL
        REFERENCES teams(id)
        ON DELETE RESTRICT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(team_id, name)
);

-- ------------------------------------------------------------
-- 9. TEAM MEMBERS
-- ------------------------------------------------------------

CREATE TABLE team_members (
    id SERIAL PRIMARY KEY,

    team_id INTEGER NOT NULL
        REFERENCES teams(id)
        ON DELETE CASCADE,

    user_id INTEGER NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(team_id, user_id)
);


CREATE TABLE public.tickets (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,

    -- Create Request form fields
    title VARCHAR(120) NOT NULL,
    team_id INTEGER NOT NULL,
    request_type_id INTEGER NOT NULL,
    priority VARCHAR(50) NOT NULL,
    impact VARCHAR(50) NOT NULL,
    urgency VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255) NOT NULL,

    -- Requester relationship
    requester_id INTEGER REFERENCES public.users(id) ON DELETE SET NULL,

    -- Ticket Queue fields
    status VARCHAR(50) NOT NULL DEFAULT 'Open',
    assigned_to INTEGER,

    -- SLA tracking fields
    response_deadline TIMESTAMPTZ,
    resolution_deadline TIMESTAMPTZ,
    first_response_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	pending_started_at TIMESTAMPTZ;

    -- Relationships
    CONSTRAINT fk_ticket_team
        FOREIGN KEY (team_id)
        REFERENCES public.teams(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_ticket_request_type
        FOREIGN KEY (request_type_id)
        REFERENCES public.request_types(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_ticket_assigned_user
        FOREIGN KEY (assigned_to)
        REFERENCES public.users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 10. TICKET COMMENTS / CONVERSATION
-- ------------------------------------------------------------

CREATE TABLE public.ticket_comments (
    id SERIAL PRIMARY KEY,

    ticket_id INTEGER NOT NULL
        REFERENCES public.tickets(id)
        ON DELETE CASCADE,

    author_id INTEGER
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    message TEXT NOT NULL,

    visibility VARCHAR(20) NOT NULL DEFAULT 'public',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_comment_visibility
        CHECK (visibility IN ('public', 'internal')),

    CONSTRAINT non_empty_comment
        CHECK (LENGTH(TRIM(message)) > 0)
);


-- ------------------------------------------------------------
-- 11. TICKET ACTIVITY HISTORY
-- ------------------------------------------------------------

CREATE TABLE public.ticket_activity (
    id SERIAL PRIMARY KEY,

    ticket_id INTEGER NOT NULL
        REFERENCES public.tickets(id)
        ON DELETE CASCADE,

    actor_id INTEGER
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    action VARCHAR(100) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    description TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. SLA POLICIES
CREATE TABLE IF NOT EXISTS sla_policies (
    id SERIAL PRIMARY KEY,
    priority VARCHAR(20) NOT NULL UNIQUE,
    response_target VARCHAR(100) NOT NULL,
    resolution_target VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_sla_priority
        CHECK (priority IN ('Low', 'Normal', 'High', 'Critical'))
);

-- Insert default policies without overwriting existing values
INSERT INTO sla_policies
    (priority, response_target, resolution_target)
VALUES
    ('Low', '8 Business Hours', '3 Business Days'),
    ('Normal', '4 Business Hours', '2 Business Days'),
    ('High', '1 Business Hour', '8 Business Hours'),
    ('Critical', '15 Minutes', '4 Business Hours')
ON CONFLICT (priority) DO NOTHING;


-- 2. GLOBAL HELPDESK SETTINGS
CREATE TABLE IF NOT EXISTS helpdesk_settings (
    id SMALLINT PRIMARY KEY DEFAULT 1,

    notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT single_settings_record CHECK (id = 1),
    CONSTRAINT valid_escalation_hours CHECK (escalation_after_hours >= 1),
    CONSTRAINT valid_reminder_intervals CHECK (
        cardinality(reminder_intervals) > 0
        AND array_position(reminder_intervals, NULL) IS NULL
        AND 0 < ALL(reminder_intervals)
    )
);

-- Create the initial settings record only if it does not exist
INSERT INTO helpdesk_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Indexes for ticket queue filtering
CREATE INDEX idx_tickets_team_id
    ON public.tickets(team_id);

CREATE INDEX idx_tickets_status
    ON public.tickets(status);

CREATE INDEX idx_tickets_assigned_to
    ON public.tickets(assigned_to);

CREATE INDEX idx_tickets_created_at
    ON public.tickets(created_at);

CREATE TABLE IF NOT EXISTS business_calendars (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    timezone VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS business_calendar_working_days (
    id SERIAL PRIMARY KEY,
    calendar_id INTEGER NOT NULL
        REFERENCES business_calendars(id) ON DELETE CASCADE,

    -- ISO weekday: Monday = 1, Sunday = 7
    day_of_week SMALLINT NOT NULL
        CHECK (day_of_week BETWEEN 1 AND 7),

    -- NULL means every occurrence of that weekday.
    -- 1 to 5 means a particular occurrence in the month.
    occurrence_in_month SMALLINT
        CHECK (occurrence_in_month BETWEEN 1 AND 5),

    is_working_day BOOLEAN NOT NULL DEFAULT TRUE,
    start_time TIME,
    end_time TIME,

    CHECK (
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

CREATE TABLE IF NOT EXISTS business_calendar_holidays (
    id SERIAL PRIMARY KEY,
    calendar_id INTEGER NOT NULL
        REFERENCES business_calendars(id) ON DELETE CASCADE,

    holiday_name VARCHAR(150) NOT NULL,
    holiday_date DATE NOT NULL,
    description TEXT,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (calendar_id, holiday_date)
);

CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,
    recipient_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    ticket_id INTEGER
        REFERENCES tickets(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 10. INDEXES
-- ------------------------------------------------------------

CREATE INDEX idx_departments_active
    ON departments(is_active);

CREATE INDEX idx_teams_department
    ON teams(department_id);

CREATE INDEX idx_teams_active
    ON teams(is_active);

CREATE INDEX idx_users_department
    ON users(department_id);

CREATE INDEX idx_users_team
    ON users(team_id);

CREATE INDEX idx_users_manager
    ON users(reporting_manager_id);

CREATE INDEX idx_users_active
    ON users(is_active);

CREATE INDEX idx_user_roles_user
    ON user_roles(user_id);

CREATE INDEX idx_user_roles_role
    ON user_roles(role_id);

CREATE INDEX idx_role_permissions_role
    ON role_permissions(role_id);

CREATE INDEX idx_role_permissions_permission
    ON role_permissions(permission_id);

CREATE INDEX idx_team_members_team
    ON team_members(team_id);

CREATE INDEX idx_team_members_user
    ON team_members(user_id);

CREATE INDEX IF NOT EXISTS idx_request_types_team
    ON request_types(team_id);

CREATE INDEX IF NOT EXISTS idx_request_types_active
    ON request_types(is_active);

CREATE INDEX idx_tickets_requester
    ON public.tickets(requester_id);

CREATE INDEX idx_ticket_comments_ticket
    ON public.ticket_comments(ticket_id, created_at);

CREATE INDEX idx_ticket_activity_ticket
    ON public.ticket_activity(ticket_id, created_at);

CREATE INDEX idx_ticket_activity_actor
    ON public.ticket_activity(actor_id);

CREATE UNIQUE INDEX IF NOT EXISTS
    uq_business_calendars_default
ON business_calendars (is_default)
WHERE is_default = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS
    uq_business_calendar_schedule
ON business_calendar_working_days (
    calendar_id,
    day_of_week,
    COALESCE(occurrence_in_month, 0)
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
ON notifications(recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_ticket
ON notifications(ticket_id);

CREATE UNIQUE INDEX uq_notifications_sla_event
ON notifications (ticket_id, recipient_id, event_type)
WHERE event_type IN (
    'RESPONSE_SLA_APPROACHING',
    'RESOLUTION_SLA_APPROACHING',
    'RESPONSE_SLA_BREACHED',
    'RESOLUTION_SLA_BREACHED'
);

-- ------------------------------------------------------------
-- COMPLETED
-- ------------------------------------------------------------

COMMIT;