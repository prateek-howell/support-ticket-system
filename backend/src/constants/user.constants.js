
export const USER_ROLES = Object.freeze({
  SUPPORT_AGENT: Object.freeze({
    code: "SUPPORT_AGENT",
    name: "support agent",
  }),
  MANAGER: Object.freeze({
    code: "MANAGER",
    name: "manager",
  }),
  SYSTEM_ADMIN: Object.freeze({
    code: "SYSTEM_ADMIN",
    name: "system administrator",
  }),
  EMPLOYEE: Object.freeze({
    code: "EMPLOYEE",
    name: "employee",
  }),
});

export const REOPENED_BY_ROLE = Object.freeze({
  EMPLOYEE: USER_ROLES.EMPLOYEE.code,
  SYSTEM_ADMIN: USER_ROLES.SYSTEM_ADMIN.code,
});
