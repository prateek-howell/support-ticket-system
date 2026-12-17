BEGIN;


-- ------------------------------------------------------------
-- 1. DEPARTMENTS
-- ------------------------------------------------------------

INSERT INTO departments (name, description)
VALUES
    ('IT', 'Information Technology and technical support');

-- ------------------------------------------------------------
-- 2. FIXED SYSTEM ROLES
-- ------------------------------------------------------------

INSERT INTO roles (name, code, description)
VALUES
    (
        'Employee',
        'EMPLOYEE',
        'Employee who can raise and track support tickets'
    ),
    (
        'Support Agent',
        'SUPPORT_AGENT',
        'Staff responsible for handling and resolving tickets'
    ),
    (
        'Manager',
        'MANAGER',
        'Manager responsible for approvals and team oversight'
    ),
    (
        'System Administrator',
        'SYSTEM_ADMIN',
        'Administrator responsible for system configuration and management'
    );


-- ------------------------------------------------------------
-- 3. PERMISSIONS
-- ------------------------------------------------------------

INSERT INTO permissions (name, code, module, description)
VALUES

-- User Management
('View Users', 'USER_VIEW', 'USER_MANAGEMENT', 'View user records'),
('Create Users', 'USER_CREATE', 'USER_MANAGEMENT', 'Create new user records'),
('Edit Users', 'USER_EDIT', 'USER_MANAGEMENT', 'Edit user information'),
('Deactivate Users', 'USER_DEACTIVATE', 'USER_MANAGEMENT', 'Deactivate user accounts'),
('Assign Roles', 'USER_ASSIGN_ROLE', 'USER_MANAGEMENT', 'Assign system roles to users'),

-- Department Management
('View Departments', 'DEPARTMENT_VIEW', 'MASTER_DATA', 'View departments'),
('Manage Departments', 'DEPARTMENT_MANAGE', 'MASTER_DATA', 'Create and edit departments'),

-- Team Management
('View Teams', 'TEAM_VIEW', 'TEAM_MANAGEMENT', 'View teams'),
('Manage Teams', 'TEAM_MANAGE', 'TEAM_MANAGEMENT', 'Create and edit teams'),
('Manage Team Members', 'TEAM_MEMBER_MANAGE', 'TEAM_MANAGEMENT', 'Assign users to teams'),

-- Ticket Management
('Create Tickets', 'TICKET_CREATE', 'TICKETS', 'Create support tickets'),
('View Own Tickets', 'TICKET_VIEW_OWN', 'TICKETS', 'View own tickets'),
('View Assigned Tickets', 'TICKET_VIEW_ASSIGNED', 'TICKETS', 'View tickets assigned to the user'),
('View Department Tickets', 'TICKET_VIEW_DEPARTMENT', 'TICKETS', 'View tickets belonging to the department'),
('View All Tickets', 'TICKET_VIEW_ALL', 'TICKETS', 'View all tickets'),
('Update Tickets', 'TICKET_UPDATE', 'TICKETS', 'Update ticket details and status'),
('Assign Tickets', 'TICKET_ASSIGN', 'TICKETS', 'Assign tickets to agents'),
('Close Tickets', 'TICKET_CLOSE', 'TICKETS', 'Close resolved tickets'),
('Comment on Tickets', 'TICKET_COMMENT', 'TICKETS', 'Add comments to tickets'),

-- Approval Management
('Approve Requests', 'APPROVAL_APPROVE', 'APPROVALS', 'Approve or reject requests'),
('View Approvals', 'APPROVAL_VIEW', 'APPROVALS', 'View pending and completed approvals'),

-- Reports
('View Own Reports', 'REPORT_VIEW_OWN', 'REPORTS', 'View personal ticket reports'),
('View Team Reports', 'REPORT_VIEW_TEAM', 'REPORTS', 'View team performance reports'),
('View Department Reports', 'REPORT_VIEW_DEPARTMENT', 'REPORTS', 'View department reports'),
('View All Reports', 'REPORT_VIEW_ALL', 'REPORTS', 'View system-wide reports'),

-- Knowledge Base
('View Knowledge Base', 'KB_VIEW', 'KNOWLEDGE_BASE', 'View knowledge base articles'),
('Manage Knowledge Base', 'KB_MANAGE', 'KNOWLEDGE_BASE', 'Create and manage knowledge base articles'),

-- Surveys
('Submit Feedback', 'SURVEY_SUBMIT', 'SURVEYS', 'Submit ticket satisfaction feedback'),
('View Survey Results', 'SURVEY_VIEW', 'SURVEYS', 'View survey responses'),

-- System Administration
('Manage System Settings', 'SYSTEM_SETTINGS', 'SYSTEM', 'Manage system configuration'),
('Manage Roles and Permissions', 'ROLE_PERMISSION_MANAGE', 'SYSTEM', 'Manage role permissions'),
('View Audit Logs', 'AUDIT_VIEW', 'SYSTEM', 'View system audit records');


-- ------------------------------------------------------------
-- 4. ROLE-PERMISSION MAPPING
-- ------------------------------------------------------------

-- EMPLOYEE PERMISSIONS

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'EMPLOYEE'
AND p.code IN (
    'TICKET_CREATE',
    'TICKET_VIEW_OWN',
    'TICKET_COMMENT',
    'KB_VIEW',
    'SURVEY_SUBMIT',
    'REPORT_VIEW_OWN'
);


-- SUPPORT AGENT PERMISSIONS

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SUPPORT_AGENT'
AND p.code IN (
    'TICKET_VIEW_ASSIGNED',
    'TICKET_UPDATE',
    'TICKET_ASSIGN',
    'TICKET_CLOSE',
    'TICKET_COMMENT',
    'KB_VIEW',
    'KB_MANAGE',
    'REPORT_VIEW_TEAM',
    'SURVEY_VIEW'
);


-- MANAGER PERMISSIONS

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'MANAGER'
AND p.code IN (
    'TICKET_VIEW_OWN',
    'TICKET_VIEW_ASSIGNED',
    'TICKET_VIEW_DEPARTMENT',
    'TICKET_UPDATE',
    'TICKET_COMMENT',
    'APPROVAL_APPROVE',
    'APPROVAL_VIEW',
    'REPORT_VIEW_TEAM',
    'REPORT_VIEW_DEPARTMENT',
    'KB_VIEW',
    'SURVEY_VIEW'
);


-- SYSTEM ADMINISTRATOR: ALL PERMISSIONS

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SYSTEM_ADMIN';


-- ------------------------------------------------------------
-- COMPLETED
-- ------------------------------------------------------------

COMMIT;
