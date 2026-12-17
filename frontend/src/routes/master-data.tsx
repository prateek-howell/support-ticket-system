import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHelpdesk } from "@/lib/helpdesk-context";
import { roles } from "@/pages/helpdesk/constants";
import { apiRequest } from "@/lib/api";

import { PAGE_SIZE, TablePagination, } from "@/components/helpdesk/table-pagination";

import type { UserRole, DemoUser, MasterTeam, MasterDepartment } from "@/lib/helpdesk";

export const Route = createFileRoute("/master-data")({
  component: MasterDataPage,
});

const roleIdMap: Record<UserRole, number> = {
  Employee: 1,
  Manager: 3,
  "System Administrator": 4,
  "Support Agent": 2,
};

const tabs = ["Departments", "Teams", "Request Types", "User Management"];
const managerTabs = ["Departments", "Teams", "User Management"];

const getUserRole = (roleName?: string): UserRole => {
  return roles.find((role) => role === roleName) ?? "Employee";
};

type UserFormData = {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  department: string;
  team: string;
  role: UserRole;
  password: string;
};

type UserApiResponse = {
  id: number;
  username: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  department_name: string | null;
  department_id: number | null;
  team_name: string | null;
  team_id: number | null;
  roles?: {
    id: number;
    name: string;
  }[];
  is_active: boolean;
};

type DatabaseUser = DemoUser & {
  firstName: string;
  lastName: string;
  departmentId: string;
  teamId: string;
  roleId: number;
};

type DepartmentRecord = MasterDepartment & {
  description?: string;
};

type DepartmentFormData = {
  id: string | null;
  name: string;
  description: string;
};

type DepartmentApiResponse = {
  success: boolean;
  data: {
    id: number;
    name: string;
    description: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
  }[];
};

type TeamApiRecord = {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  department_id: number | null;
  department_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type TeamApiResponse = {
  success: boolean;
  data: TeamApiRecord[];
};

type SingleTeamApiResponse = {
  success: boolean;
  message?: string;
  data: TeamApiRecord;
};

type RequestTypeRecord = {
  id: string;
  name: string;
  description: string;
  teamId: string;
  teamName: string;
  departmentName: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type RequestTypeApiRecord = {
  id: number;
  name: string;
  description: string | null;
  team_id: number;
  team_name: string;
  department_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type RequestTypeApiResponse = {
  success: boolean;
  data: RequestTypeApiRecord[];
};

type RequestTypeFormData = {
  name: string;
  description: string;
  teamId: string;
};

const emptyRequestTypeForm: RequestTypeFormData = {
  name: "",
  description: "",
  teamId: "",
};

const emptyUserForm: UserFormData = {
  username: "",
  firstName: "",
  lastName: "",
  email: "",
  department: "",
  team: "",
  role: "Employee",
  password: "",
};

const emptyDepartmentForm: DepartmentFormData = {
  id: null,
  name: "",
  description: "",
};

function MasterDataPage() {
  const [activeTab, setActiveTab] = useState("User Management");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All roles");

   // PAGINATION STATE
  const [userPage, setUserPage] = useState(1);
  const [departmentPage, setDepartmentPage] = useState(1);
  const [teamPage, setTeamPage] = useState(1);
  const [requestTypePage, setRequestTypePage] = useState(1);

  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<DatabaseUser | null>(null);

  const [userForm, setUserForm] = useState<UserFormData>({
    ...emptyUserForm,
  });

  // --------------------------------------------------
  // DEPARTMENT STATE
  // --------------------------------------------------

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [departmentLoading, setDepartmentLoading] = useState(true);
  const [departmentError, setDepartmentError] = useState("");
  const [departmentSaving, setDepartmentSaving] = useState(false);

  const [departmentForm, setDepartmentForm] = useState<DepartmentFormData>({
    ...emptyDepartmentForm,
  });

  const [showDepartmentModal, setShowDepartmentModal] = useState(false);

  // --------------------------------------------------
  // TEAM STATE
  // --------------------------------------------------

  const [teams, setTeams] = useState<MasterTeam[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [teamError, setTeamError] = useState("");
  const [teamSaving, setTeamSaving] = useState(false);

  const [showTeamModal, setShowTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<MasterTeam | null>(null);

  const [teamForm, setTeamForm] = useState({
    name: "",
    departmentId: "",
    description: "",
  });

  // --------------------------------------------------
  // REQUEST TYPE STATE
  // --------------------------------------------------

  const [requestTypes, setRequestTypes] = useState<RequestTypeRecord[]>([]);
  const [requestTypeLoading, setRequestTypeLoading] = useState(true);
  const [requestTypeError, setRequestTypeError] = useState("");
  const [requestTypeSaving, setRequestTypeSaving] = useState(false);
  const [showRequestTypeModal, setShowRequestTypeModal] = useState(false);
  const [editingRequestType, setEditingRequestType] = useState<RequestTypeRecord | null>(null);
  const [requestTypeForm, setRequestTypeForm] = useState<RequestTypeFormData>({
    ...emptyRequestTypeForm,
  });

  // --------------------------------------------------
  // USERS STATE
  // --------------------------------------------------

  const [users, setUsers] = useState<DatabaseUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");

  const fetchUsers = async () => {
    try {
      setUsersLoading(true);
      setUsersError("");

      const response = await apiRequest<{
        success: boolean;
        data: UserApiResponse[];
      }>("/users");

      const mappedUsers: DatabaseUser[] = response.data.map((user) => {
        const firstName = user.first_name || "";
        const lastName = user.last_name || "";

        return {
          id: String(user.id),
          username: user.username,
          name: `${firstName} ${lastName}`.trim(),
          firstName,
          lastName,
          email: user.email,
          department: user.department_name || "",
          departmentId: user.department_id ? String(user.department_id) : "",
          team: user.team_name || "",
          teamId: user.team_id ? String(user.team_id) : "",
          role: getUserRole(user.roles?.[0]?.name),
          roleId: user.roles?.[0]?.id || 1,
          isActive: user.is_active,
        };
      });

      setUsers(mappedUsers);
    } catch (error) {
      console.error("Failed to fetch users:", error);

      setUsersError(error instanceof Error ? error.message : "Failed to load users.");
    } finally {
      setUsersLoading(false);
    }
  };

  // --------------------------------------------------
  // HELPDESK CONTEXT
  // --------------------------------------------------

  const { currentUser } = useHelpdesk();

  const isManager = currentUser.role === "Manager";

  const visibleTabs = isManager ? managerTabs : tabs;

  useEffect(() => {
    if (isManager && !managerTabs.includes(activeTab)) {
      setActiveTab("User Management");
    }
  }, [isManager, activeTab]);

  // RESET PAGINATION WHEN SEARCH OR FILTER CHANGES
  useEffect(() => {
    setUserPage(1);
  }, [search, roleFilter]);

  // RESET PAGINATION WHEN MASTER DATA TAB CHANGES
  useEffect(() => {
    setUserPage(1);
    setDepartmentPage(1);
    setTeamPage(1);
    setRequestTypePage(1);
  }, [activeTab]);

  // KEEP CURRENT PAGE VALID WHEN RECORDS ARE REMOVED
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(departments.length / PAGE_SIZE));
    if (departmentPage > totalPages) setDepartmentPage(totalPages);
  }, [departments.length, departmentPage]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(teams.length / PAGE_SIZE));
    if (teamPage > totalPages) setTeamPage(totalPages);
  }, [teams.length, teamPage]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(requestTypes.length / PAGE_SIZE));
    if (requestTypePage > totalPages) setRequestTypePage(totalPages);
  }, [requestTypes.length, requestTypePage]);

  // --------------------------------------------------
  // DEPARTMENT API
  // --------------------------------------------------

  const fetchDepartments = async () => {
    try {
      setDepartmentLoading(true);
      setDepartmentError("");

      const response = await apiRequest<DepartmentApiResponse>("/departments");

      const mappedDepartments: DepartmentRecord[] = response.data.map((department) => ({
        id: String(department.id),
        name: department.name,
        description: department.description ?? "",
        isActive: department.is_active,
        createdAt: department.created_at,
        updatedAt: department.updated_at,
      }));

      setDepartments(mappedDepartments);
    } catch (error) {
      console.error("Failed to load departments:", error);

      setDepartmentError(error instanceof Error ? error.message : "Failed to load departments.");
    } finally {
      setDepartmentLoading(false);
    }
  };

  // --------------------------------------------------
  // TEAM API
  // --------------------------------------------------

  const fetchTeams = async () => {
    try {
      setTeamLoading(true);
      setTeamError("");

      const response = await apiRequest<TeamApiResponse>("/teams");

      const mappedTeams: MasterTeam[] = response.data.map((team) => ({
        id: String(team.id),
        name: team.name,
        departmentId: String(team.department_id ?? ""),
        description: team.description ?? "",
        isActive: team.is_active,
        createdBy: "",
        createdAt: team.created_at,
        updatedAt: team.updated_at,
      }));

      setTeams(mappedTeams);
    } catch (error) {
      console.error("Failed to load teams:", error);

      setTeamError(error instanceof Error ? error.message : "Failed to load teams.");
    } finally {
      setTeamLoading(false);
    }
  };

  // --------------------------------------------------
  // REQUEST TYPE API
  // --------------------------------------------------

  const fetchRequestTypes = async () => {
    try {
      setRequestTypeLoading(true);
      setRequestTypeError("");

      const response = await apiRequest<RequestTypeApiResponse>("/request-types");

      const mappedRequestTypes: RequestTypeRecord[] = response.data.map((requestType) => ({
        id: String(requestType.id),
        name: requestType.name,
        description: requestType.description ?? "",
        teamId: String(requestType.team_id),
        teamName: requestType.team_name,
        departmentName: requestType.department_name ?? "",
        isActive: requestType.is_active,
        createdAt: requestType.created_at,
        updatedAt: requestType.updated_at,
      }));

      setRequestTypes(mappedRequestTypes);
    } catch (error) {
      console.error("Failed to load request types:", error);
      setRequestTypeError(error instanceof Error ? error.message : "Failed to load request types.");
    } finally {
      setRequestTypeLoading(false);
    }
  };

  // --------------------------------------------------
  // LOAD MASTER DATA
  // --------------------------------------------------

  useEffect(() => {
    fetchDepartments();
    fetchTeams();
    fetchUsers();

    if (!isManager) {
      fetchRequestTypes();
    }
  }, [isManager]);

  // --------------------------------------------------
  // DEPARTMENT OPTIONS FOR USER MANAGEMENT
  // DATABASE ONLY
  // --------------------------------------------------

  const departmentOptions = departments
    .filter((department) => department.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));

  // --------------------------------------------------
  // TEAM OPTIONS FOR USER MANAGEMENT
  // FILTERED BY SELECTED DEPARTMENT
  // DATABASE ONLY
  // --------------------------------------------------

  const selectedDepartmentRecord = departments.find(
    (department) => department.name === userForm.department,
  );

  const teamOptions = teams
    .filter(
      (team) =>
        team.isActive &&
        selectedDepartmentRecord &&
        team.departmentId === selectedDepartmentRecord.id,
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  // --------------------------------------------------
  // FILTER USERS
  // --------------------------------------------------

  const filteredUsers = users.filter((user) => {
    const matchesSearch = `
      ${user.username}
      ${user.name}
      ${user.email}
      ${user.department}
      ${user.team}
    `
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesRole = roleFilter === "All roles" || user.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));

    if (userPage > totalPages) {
      setUserPage(totalPages);
    }
  }, [filteredUsers.length, userPage]);

  // --------------------------------------------------
  // PAGINATION DATA
  // --------------------------------------------------

  const sortedUsers = [...filteredUsers].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  const paginatedUsers = sortedUsers.slice(
    (userPage - 1) * PAGE_SIZE,
    userPage * PAGE_SIZE,
  );

  const sortedDepartments = [...departments].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  const paginatedDepartments = sortedDepartments.slice(
    (departmentPage - 1) * PAGE_SIZE,
    departmentPage * PAGE_SIZE,
  );

  const sortedTeams = [...teams].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  const paginatedTeams = sortedTeams.slice(
    (teamPage - 1) * PAGE_SIZE,
    teamPage * PAGE_SIZE,
  );

  const sortedRequestTypes = [...requestTypes].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  const paginatedRequestTypes = sortedRequestTypes.slice(
    (requestTypePage - 1) * PAGE_SIZE,
    requestTypePage * PAGE_SIZE,
  );

  // --------------------------------------------------
  // OPEN ADD USER MODAL
  // --------------------------------------------------

  const handleOpenAddUser = () => {
    setEditingUser(null);

    setUserForm({
      ...emptyUserForm,
      department: departmentOptions[0]?.name ?? "",
      team: "",
    });

    setShowUserModal(true);
  };

  // --------------------------------------------------
  // OPEN EDIT USER MODAL
  // --------------------------------------------------

  const handleOpenEditUser = (user: DatabaseUser) => {
    const nameParts = user.name.trim().split(/\s+/);

    const firstName = nameParts[0] ?? "";
    const lastName = nameParts.slice(1).join(" ");

    setEditingUser(user);

    setUserForm({
      username: user.username,
      firstName,
      lastName,
      email: user.email,
      department: user.department,
      team: user.team,
      role: user.role,
      password: "",
    });

    setShowUserModal(true);
  };

  // --------------------------------------------------
  // CLOSE USER MODAL
  // --------------------------------------------------

  const handleCloseUserModal = () => {
    setShowUserModal(false);
    setEditingUser(null);
    setUserForm({ ...emptyUserForm });
  };

  // --------------------------------------------------
  // SAVE USER
  // STILL USES EXISTING LOCAL HELPDESK CONTEXT
  // --------------------------------------------------

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();

    if (
      !userForm.username.trim() ||
      !userForm.firstName.trim() ||
      !userForm.lastName.trim() ||
      !userForm.email.trim() ||
      !userForm.department ||
      !userForm.team
    ) {
      alert("Please fill in all required fields.");
      return;
    }

    if (!editingUser && userForm.password.length < 8) {
      alert("Password must contain at least 8 characters.");
      return;
    }

    const selectedDepartment = departments.find(
      (department) => department.name === userForm.department,
    );

    const selectedTeam = teams.find(
      (team) => team.name === userForm.team && team.departmentId === selectedDepartment?.id,
    );

    if (!selectedDepartment || !selectedTeam) {
      alert("Please select a valid department and team.");
      return;
    }

    const payload: Record<string, unknown> = {
      username: userForm.username.trim(),
      first_name: userForm.firstName.trim(),
      last_name: userForm.lastName.trim(),
      email: userForm.email.trim(),
      department_id: Number(selectedDepartment.id),
      team_id: Number(selectedTeam.id),
      role_id: roleIdMap[userForm.role],
      designation: userForm.role,
    };

    if (userForm.password.trim()) {
      payload["password"] = userForm.password;
    }

    try {
      if (editingUser) {
        await apiRequest(`/users/${editingUser.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        alert("User updated successfully.");
      } else {
        await apiRequest("/users", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        alert("User created successfully.");
      }

      await fetchUsers();

      setShowUserModal(false);
      setEditingUser(null);
      setUserForm({
        username: "",
        firstName: "",
        lastName: "",
        email: "",
        department: "",
        team: "",
        role: "Employee",
        password: "",
      });
    } catch (error) {
      console.error("Failed to save user:", error);

      alert(error instanceof Error ? error.message : "Unable to save user.");
    }
  };

  // --------------------------------------------------
  // ACTIVATE / DEACTIVATE USER
  // --------------------------------------------------

  const handleToggleUserStatus = async (user: DatabaseUser) => {
    const newStatus = !user.isActive;

    try {
      await apiRequest(`/users/${user.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          is_active: newStatus,
        }),
      });

      await fetchUsers();

      alert(newStatus ? `${user.name} has been activated.` : `${user.name} has been deactivated.`);
    } catch (error) {
      console.error("Failed to update user status:", error);

      alert(error instanceof Error ? error.message : "Failed to update user status.");
    }
  };

  // --------------------------------------------------
  // OPEN ADD DEPARTMENT
  // --------------------------------------------------

  const handleOpenAddDepartment = () => {
    setDepartmentForm({ ...emptyDepartmentForm });
    setShowDepartmentModal(true);
  };

  // --------------------------------------------------
  // OPEN EDIT DEPARTMENT
  // --------------------------------------------------

  const handleOpenEditDepartment = (department: DepartmentRecord) => {
    setDepartmentForm({
      id: department.id,
      name: department.name,
      description: department.description ?? "",
    });

    setShowDepartmentModal(true);
  };

  // --------------------------------------------------
  // CLOSE DEPARTMENT MODAL
  // --------------------------------------------------

  const handleCloseDepartmentModal = () => {
    if (departmentSaving) return;

    setShowDepartmentModal(false);
    setDepartmentForm({ ...emptyDepartmentForm });
  };

  // --------------------------------------------------
  // SAVE DEPARTMENT
  // --------------------------------------------------

  const handleSaveDepartment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = departmentForm.name.trim();
    const description = departmentForm.description.trim();

    if (!name) {
      alert("Department name is required.");
      return;
    }

    const duplicateExists = departments.some(
      (department) =>
        department.id !== departmentForm.id && department.name.toLowerCase() === name.toLowerCase(),
    );

    if (duplicateExists) {
      alert("A department with this name already exists.");
      return;
    }

    try {
      setDepartmentSaving(true);

      if (departmentForm.id) {
        await apiRequest(`/departments/${departmentForm.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name,
            description,
          }),
        });

        alert("Department updated successfully.");
      } else {
        await apiRequest("/departments", {
          method: "POST",
          body: JSON.stringify({
            name,
            description,
          }),
        });

        alert("Department created successfully.");
      }

      setShowDepartmentModal(false);
      setDepartmentForm({ ...emptyDepartmentForm });

      await fetchDepartments();
    } catch (error) {
      console.error("Failed to save department:", error);

      alert(error instanceof Error ? error.message : "Failed to save department.");
    } finally {
      setDepartmentSaving(false);
    }
  };

  // --------------------------------------------------
  // ACTIVATE / DEACTIVATE DEPARTMENT
  // --------------------------------------------------

  const handleToggleDepartmentStatus = async (department: DepartmentRecord) => {
    const newStatus = !department.isActive;

    try {
      await apiRequest(`/departments/${department.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          is_active: newStatus,
        }),
      });

      await fetchDepartments();
    } catch (error) {
      console.error("Failed to update department status:", error);

      alert(error instanceof Error ? error.message : "Failed to update department status.");
    }
  };

  // --------------------------------------------------
  // OPEN ADD TEAM MODAL
  // --------------------------------------------------

  const handleOpenAddTeam = () => {
    setEditingTeam(null);

    setTeamForm({
      name: "",
      departmentId: departments.find((department) => department.isActive)?.id ?? "",
      description: "",
    });

    setShowTeamModal(true);
  };

  // --------------------------------------------------
  // OPEN EDIT TEAM MODAL
  // --------------------------------------------------

  const handleOpenEditTeam = (team: MasterTeam) => {
    setEditingTeam(team);

    setTeamForm({
      name: team.name,
      departmentId: team.departmentId,
      description: team.description ?? "",
    });

    setShowTeamModal(true);
  };

  // --------------------------------------------------
  // CLOSE TEAM MODAL
  // --------------------------------------------------

  const handleCloseTeamModal = () => {
    if (teamSaving) return;

    setShowTeamModal(false);
    setEditingTeam(null);

    setTeamForm({
      name: "",
      departmentId: "",
      description: "",
    });
  };

  // --------------------------------------------------
  // SAVE TEAM
  // DATABASE-CONNECTED
  // --------------------------------------------------

  const handleSaveTeam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = teamForm.name.trim();
    const departmentId = teamForm.departmentId;
    const description = teamForm.description.trim();

    if (!name || !departmentId) {
      alert("Team name and department are required.");
      return;
    }

    const duplicateExists = teams.some(
      (team) =>
        team.id !== editingTeam?.id &&
        team.departmentId === departmentId &&
        team.name.toLowerCase() === name.toLowerCase(),
    );

    if (duplicateExists) {
      alert("A team with this name already exists in this department.");
      return;
    }

    try {
      setTeamSaving(true);

      const payload = {
        name,
        description,
        department_id: Number(departmentId),
      };

      if (editingTeam) {
        await apiRequest<SingleTeamApiResponse>(`/teams/${editingTeam.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest<SingleTeamApiResponse>("/teams", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setShowTeamModal(false);
      setEditingTeam(null);

      setTeamForm({
        name: "",
        departmentId: "",
        description: "",
      });

      await fetchTeams();

      alert(editingTeam ? "Team updated successfully." : "Team created successfully.");
    } catch (error) {
      console.error("Failed to save team:", error);

      alert(error instanceof Error ? error.message : "Failed to save team.");
    } finally {
      setTeamSaving(false);
    }
  };

  // --------------------------------------------------
  // ACTIVATE / DEACTIVATE TEAM
  // DATABASE-CONNECTED
  // --------------------------------------------------

  const handleToggleTeamStatus = async (team: MasterTeam) => {
    try {
      await apiRequest<SingleTeamApiResponse>(`/teams/${team.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          is_active: !team.isActive,
        }),
      });

      await fetchTeams();
    } catch (error) {
      console.error("Failed to update team status:", error);

      alert(error instanceof Error ? error.message : "Failed to update team status.");
    }
  };

  // --------------------------------------------------
  // OPEN ADD REQUEST TYPE
  // --------------------------------------------------

  const handleOpenAddRequestType = () => {
    setEditingRequestType(null);
    setRequestTypeForm({
      ...emptyRequestTypeForm,
      teamId: teams.find((team) => team.isActive)?.id ?? "",
    });
    setShowRequestTypeModal(true);
  };

  // --------------------------------------------------
  // OPEN EDIT REQUEST TYPE
  // --------------------------------------------------

  const handleOpenEditRequestType = (requestType: RequestTypeRecord) => {
    setEditingRequestType(requestType);
    setRequestTypeForm({
      name: requestType.name,
      description: requestType.description,
      teamId: requestType.teamId,
    });
    setShowRequestTypeModal(true);
  };

  // --------------------------------------------------
  // CLOSE REQUEST TYPE MODAL
  // --------------------------------------------------

  const handleCloseRequestTypeModal = () => {
    if (requestTypeSaving) return;
    setShowRequestTypeModal(false);
    setEditingRequestType(null);
    setRequestTypeForm({ ...emptyRequestTypeForm });
  };

  // --------------------------------------------------
  // SAVE REQUEST TYPE
  // --------------------------------------------------

  const handleSaveRequestType = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = requestTypeForm.name.trim();
    const description = requestTypeForm.description.trim();
    const selectedTeam = teams.find((team) => team.id === requestTypeForm.teamId && team.isActive);

    if (!name || !selectedTeam) {
      alert("Request type name and an active team are required.");
      return;
    }

    const duplicateExists = requestTypes.some(
      (requestType) =>
        requestType.id !== editingRequestType?.id &&
        requestType.teamId === selectedTeam.id &&
        requestType.name.toLowerCase() === name.toLowerCase(),
    );

    if (duplicateExists) {
      alert("A request type with this name already exists for the selected team.");
      return;
    }

    const payload = {
      name,
      description,
      team_id: Number(selectedTeam.id),
    };

    try {
      setRequestTypeSaving(true);

      if (editingRequestType) {
        await apiRequest(`/request-types/${editingRequestType.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/request-types", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setShowRequestTypeModal(false);
      setEditingRequestType(null);
      setRequestTypeForm({ ...emptyRequestTypeForm });
      await fetchRequestTypes();

      alert(
        editingRequestType
          ? "Request type updated successfully."
          : "Request type created successfully.",
      );
    } catch (error) {
      console.error("Failed to save request type:", error);
      alert(error instanceof Error ? error.message : "Failed to save request type.");
    } finally {
      setRequestTypeSaving(false);
    }
  };

  // --------------------------------------------------
  // ACTIVATE / DEACTIVATE REQUEST TYPE
  // --------------------------------------------------

  const handleToggleRequestTypeStatus = async (requestType: RequestTypeRecord) => {
    try {
      await apiRequest(`/request-types/${requestType.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !requestType.isActive }),
      });

      await fetchRequestTypes();
    } catch (error) {
      console.error("Failed to update request type status:", error);
      alert(error instanceof Error ? error.message : "Failed to update request type status.");
    }
  };

  // --------------------------------------------------
  // PAGE
  // --------------------------------------------------

  return (
    <div className="space-y-7">
      {/* Page Header */}

      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          System Administration
        </p>

        <h1 className="mt-1 text-2xl font-bold tracking-tight">Master Data</h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Manage users, departments, teams, roles and system access.
        </p>
      </div>

      {/* Master Data Tabs */}

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {visibleTabs.map((tab) => (
          <Button
            key={tab}
            variant={activeTab === tab ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </Button>
        ))}
      </div>

      {/* ================================================= */}
      {/* USER MANAGEMENT                                    */}
      {/* ================================================= */}

      {activeTab === "User Management" && (
        <div className="space-y-5">
          {/* User Header */}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">User Management</h2>

              <p className="text-sm text-muted-foreground">View and manage system users.</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-sm text-muted-foreground">
                Total users: <span className="font-semibold text-foreground">{users.length}</span>
              </div>

              {!isManager && (
                <Button size="sm" onClick={handleOpenAddUser}>
                  + Add User
                </Button>
              )}
            </div>
          </div>

          {/* Search and Filter */}

          <div className="flex flex-wrap gap-3">
            <Input
              placeholder="Search users, email, department or team..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-9 max-w-md"
            />

            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="All roles">All roles</option>

              {roles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          {/* Users Table */}

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Team</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {!isManager && <th className="px-4 py-3 font-medium">Actions</th>}
                </tr>
              </thead>

              <tbody>
                {paginatedUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="border-b border-border last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-4 py-3 font-medium">{user.username}</td>

                      <td className="px-4 py-3">{user.name}</td>

                      <td className="px-4 py-3 text-muted-foreground">{user.email}</td>

                      <td className="px-4 py-3">{user.department}</td>

                      <td className="px-4 py-3">{user.team}</td>

                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-md border border-border px-2 py-1 text-xs">
                          {user.role}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-1 text-xs ${
                            user.isActive
                              ? "border-green-500/30 text-green-600"
                              : "border-border text-muted-foreground"
                          }`}
                        >
                          {user.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {!isManager && (
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditUser(user)}
                            >
                              Edit
                            </Button>

                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(user)}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                user.isActive ? "bg-primary" : "bg-muted"
                              }`}
                              title={user.isActive ? "Deactivate user" : "Activate user"}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  user.isActive ? "translate-x-6" : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}

                {filteredUsers.length === 0 && (
                  <tr>
                    <td
                      colSpan={isManager ? 7 : 8}
                      className="px-4 py-10 text-center text-muted-foreground"
                    >
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={userPage}
            totalItems={filteredUsers.length}
            onPageChange={setUserPage}
          />
        </div>
      )}

      {/* ================================================= */}
      {/* ADD / EDIT USER POPUP                              */}
      {/* ================================================= */}

      {!isManager && showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">
                  {editingUser ? "Edit User" : "Add New User"}
                </h3>

                <p className="mt-1 text-sm text-muted-foreground">
                  {editingUser
                    ? "Update user details."
                    : "Enter the details of the new system user."}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseUserModal}
                className="text-xl text-muted-foreground hover:text-foreground"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Username */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">Username *</label>

                  <Input
                    required
                    placeholder="Enter username"
                    value={userForm.username}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        username: event.target.value,
                      })
                    }
                  />
                </div>

                {/* First Name */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">First Name *</label>

                  <Input
                    required
                    placeholder="Enter first name"
                    value={userForm.firstName}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        firstName: event.target.value,
                      })
                    }
                  />
                </div>

                {/* Last Name */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">Last Name *</label>

                  <Input
                    required
                    placeholder="Enter last name"
                    value={userForm.lastName}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        lastName: event.target.value,
                      })
                    }
                  />
                </div>

                {/* Email */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">Email Address *</label>

                  <Input
                    required
                    type="email"
                    placeholder="Enter email address"
                    value={userForm.email}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        email: event.target.value,
                      })
                    }
                  />
                </div>

                {/* Department Dropdown */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">Department *</label>

                  <select
                    required
                    value={userForm.department}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        department: event.target.value,
                        team: "",
                      })
                    }
                    disabled={departmentLoading || !!departmentError}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
                  >
                    <option value="">
                      {departmentLoading
                        ? "Loading departments..."
                        : departmentError
                          ? "Unable to load departments"
                          : "Select department"}
                    </option>

                    {departmentOptions.map((department) => (
                      <option key={department.id} value={department.name}>
                        {department.name}
                      </option>
                    ))}
                  </select>

                  {!departmentLoading && !departmentError && departmentOptions.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No active departments available. Please create a department first.
                    </p>
                  )}

                  {departmentError && <p className="text-xs text-destructive">{departmentError}</p>}
                </div>

                {/* Team Dropdown */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">Team *</label>

                  <select
                    required
                    value={userForm.team}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        team: event.target.value,
                      })
                    }
                    disabled={
                      !userForm.department || teamLoading || departmentLoading || !!teamError
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
                  >
                    <option value="">
                      {!userForm.department
                        ? "Select department first"
                        : teamLoading
                          ? "Loading teams..."
                          : teamError
                            ? "Unable to load teams"
                            : "Select team"}
                    </option>

                    {teamOptions.map((team) => (
                      <option key={team.id} value={team.name}>
                        {team.name}
                      </option>
                    ))}
                  </select>

                  {userForm.department &&
                    !teamLoading &&
                    !teamError &&
                    teamOptions.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        No active teams available for this department.
                      </p>
                    )}

                  {teamError && <p className="text-xs text-destructive">{teamError}</p>}
                </div>

                {/* Role */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">System Role *</label>

                  <select
                    value={userForm.role}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        role: event.target.value as UserRole,
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {roles.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Password */}

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    {editingUser ? "New Password" : "Password *"}
                  </label>

                  <Input
                    type="password"
                    required={!editingUser}
                    autoComplete="new-password"
                    placeholder={
                      editingUser ? "Leave blank to keep current password" : "Enter password"
                    }
                    value={userForm.password}
                    onChange={(event) =>
                      setUserForm({
                        ...userForm,
                        password: event.target.value,
                      })
                    }
                  />

                  {editingUser && (
                    <p className="text-xs text-muted-foreground">
                      Leave blank if you do not want to change the password.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" size="sm" onClick={handleCloseUserModal}>
                  Cancel
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    departmentLoading ||
                    teamLoading ||
                    !!departmentError ||
                    !!teamError ||
                    departmentOptions.length === 0 ||
                    teamOptions.length === 0
                  }
                >
                  {editingUser ? "Save Changes" : "Save User"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* DEPARTMENTS                                        */}
      {/* ================================================= */}

      {activeTab === "Departments" && (
        <div className="space-y-5">
          {/* Department Header */}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Department Management</h2>

              <p className="text-sm text-muted-foreground">
                View and manage organizational departments.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-sm text-muted-foreground">
                Total departments:{" "}
                <span className="font-semibold text-foreground">{departments.length}</span>
              </div>

              {!isManager && (
                <Button size="sm" onClick={handleOpenAddDepartment}>
                  + Add Department
                </Button>
              )}
            </div>
          </div>

          {/* Department Add / Edit Popup */}

          {!isManager && showDepartmentModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">
                      {departmentForm.id ? "Edit Department" : "Add New Department"}
                    </h3>

                    <p className="mt-1 text-sm text-muted-foreground">
                      {departmentForm.id
                        ? "Update department details."
                        : "Enter the details of the new department."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseDepartmentModal}
                    disabled={departmentSaving}
                    className="text-xl text-muted-foreground hover:text-foreground"
                  >
                    ×
                  </button>
                </div>

                <form onSubmit={handleSaveDepartment} className="mt-6 space-y-5">
                  {/* Department Name */}

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Department Name *</label>

                    <Input
                      required
                      value={departmentForm.name}
                      onChange={(event) =>
                        setDepartmentForm({
                          ...departmentForm,
                          name: event.target.value,
                        })
                      }
                      placeholder="Enter department name"
                    />
                  </div>

                  {/* Description */}

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Description</label>

                    <textarea
                      rows={3}
                      value={departmentForm.description}
                      onChange={(event) =>
                        setDepartmentForm({
                          ...departmentForm,
                          description: event.target.value,
                        })
                      }
                      placeholder="Enter department description"
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  {/* Modal Actions */}

                  <div className="flex justify-end gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCloseDepartmentModal}
                      disabled={departmentSaving}
                    >
                      Cancel
                    </Button>

                    <Button type="submit" size="sm" disabled={departmentSaving}>
                      {departmentSaving
                        ? "Saving..."
                        : departmentForm.id
                          ? "Save Changes"
                          : "Save Department"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Loading State */}

          {departmentLoading && (
            <div className="rounded-lg border border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Loading departments...
            </div>
          )}

          {/* Error State */}

          {!departmentLoading && departmentError && (
            <div className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">
              <p>{departmentError}</p>

              <Button variant="outline" size="sm" className="mt-3" onClick={fetchDepartments}>
                Retry
              </Button>
            </div>
          )}

          {/* Departments Table */}

          {!departmentLoading && !departmentError && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="border-b border-border text-left">
                    <th className="px-4 py-3 font-medium">Department Name</th>

                    <th className="px-4 py-3 font-medium">Status</th>

                    <th className="px-4 py-3 font-medium">Created Date</th>

                    {!isManager && <th className="px-4 py-3 font-medium">Actions</th>}
                  </tr>
                </thead>

                <tbody>
                  {paginatedDepartments.map((department) => (
                      <tr
                        key={department.id}
                        className="border-b border-border last:border-0 hover:bg-muted/30"
                      >
                        <td className="px-4 py-3 font-medium">{department.name}</td>

                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-1 text-xs ${
                              department.isActive
                                ? "border-green-500/30 text-green-600"
                                : "border-border text-muted-foreground"
                            }`}
                          >
                            {department.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-muted-foreground">
                          {department.createdAt
                            ? new Date(department.createdAt).toLocaleDateString("en-IN")
                            : "—"}
                        </td>

                        {!isManager && (
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {/* Edit */}

                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditDepartment(department)}
                              >
                                Edit
                              </Button>

                              {/* Activate / Deactivate */}

                              <button
                                type="button"
                                onClick={() => handleToggleDepartmentStatus(department)}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                  department.isActive ? "bg-primary" : "bg-muted"
                                }`}
                                title={department.isActive ? "Deactivate" : "Activate"}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                    department.isActive ? "translate-x-6" : "translate-x-1"
                                  }`}
                                />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}

                  {departments.length === 0 && (
                    <tr>
                      <td
                        colSpan={isManager ? 4 : 5}
                        className="px-4 py-10 text-center text-muted-foreground"
                      >
                        No departments found. Click Add Department to create your first department.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            currentPage={departmentPage}
            totalItems={departments.length}
            onPageChange={setDepartmentPage}
          />
        </div>
      )}

      {/* ================================================= */}
      {/* TEAMS                                              */}
      {/* ================================================= */}

      {activeTab === "Teams" && (
        <div className="space-y-5">
          {/* Team Header */}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Team Management</h2>

              <p className="text-sm text-muted-foreground">
                Create teams, assign departments and manage team status.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-sm text-muted-foreground">
                Total teams: <span className="font-semibold text-foreground">{teams.length}</span>
              </div>

              {!isManager && (
                <Button size="sm" onClick={handleOpenAddTeam}>
                  + Add Team
                </Button>
              )}
            </div>
          </div>

          {/* Add / Edit Team Popup */}

          {!isManager && showTeamModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">
                      {editingTeam ? "Edit Team" : "Add New Team"}
                    </h3>

                    <p className="mt-1 text-sm text-muted-foreground">
                      {editingTeam ? "Update team details." : "Enter the details of the new team."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseTeamModal}
                    disabled={teamSaving}
                    className="text-xl text-muted-foreground hover:text-foreground"
                  >
                    ×
                  </button>
                </div>

                <form onSubmit={handleSaveTeam} className="mt-6 space-y-4">
                  {/* Team Name */}

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Team Name *</label>

                    <Input
                      required
                      placeholder="Enter team name"
                      value={teamForm.name}
                      onChange={(event) =>
                        setTeamForm({
                          ...teamForm,
                          name: event.target.value,
                        })
                      }
                    />
                  </div>

                  {/* Department */}

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Department *</label>

                    <select
                      required
                      value={teamForm.departmentId}
                      onChange={(event) =>
                        setTeamForm({
                          ...teamForm,
                          departmentId: event.target.value,
                        })
                      }
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="">Select department</option>

                      {departments
                        .filter((department) => department.isActive)
                        .map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* Description */}

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Description</label>

                    <textarea
                      rows={3}
                      placeholder="Enter team description"
                      value={teamForm.description}
                      onChange={(event) =>
                        setTeamForm({
                          ...teamForm,
                          description: event.target.value,
                        })
                      }
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  {/* Form Actions */}

                  <div className="flex justify-end gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCloseTeamModal}
                      disabled={teamSaving}
                    >
                      Cancel
                    </Button>

                    <Button type="submit" size="sm" disabled={teamSaving}>
                      {teamSaving ? "Saving..." : editingTeam ? "Save Changes" : "Save Team"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Team Loading State */}

          {teamLoading && (
            <div className="rounded-lg border border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Loading teams...
            </div>
          )}

          {/* Team Error State */}

          {!teamLoading && teamError && (
            <div className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">
              <p>{teamError}</p>

              <Button variant="outline" size="sm" className="mt-3" onClick={fetchTeams}>
                Retry
              </Button>
            </div>
          )}

          {/* Teams Table */}

          {!teamLoading && !teamError && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="border-b border-border text-left">
                    <th className="px-4 py-3 font-medium">Team Name</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Created Date</th>
                    {!isManager && <th className="px-4 py-3 font-medium">Actions</th>}
                  </tr>
                </thead>

                <tbody>
                  {paginatedTeams.map((team) => {
                      const department = departments.find(
                        (department) => department.id === team.departmentId,
                      );

                      return (
                        <tr
                          key={team.id}
                          className="border-b border-border last:border-0 hover:bg-muted/30"
                        >
                          <td className="px-4 py-3 font-medium">{team.name}</td>

                          <td className="px-4 py-3">{department?.name ?? "—"}</td>

                          <td className="px-4 py-3 text-muted-foreground">
                            {team.description || "—"}
                          </td>

                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-md border px-2 py-1 text-xs ${
                                team.isActive
                                  ? "border-green-500/30 text-green-600"
                                  : "border-border text-muted-foreground"
                              }`}
                            >
                              {team.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-muted-foreground">
                            {team.createdAt
                              ? new Date(team.createdAt).toLocaleDateString("en-IN")
                              : "—"}
                          </td>

                          {!isManager && (
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenEditTeam(team)}
                                >
                                  Edit
                                </Button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleTeamStatus(team)}
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                    team.isActive ? "bg-primary" : "bg-muted"
                                  }`}
                                  title={team.isActive ? "Deactivate team" : "Activate team"}
                                >
                                  <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                      team.isActive ? "translate-x-6" : "translate-x-1"
                                    }`}
                                  />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                  {teams.length === 0 && (
                    <tr>
                      <td
                        colSpan={isManager ? 6 : 7}
                        className="px-4 py-10 text-center text-muted-foreground"
                      >
                        No teams found. Click Add Team to create your first team.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            currentPage={teamPage}
            totalItems={teams.length}
            onPageChange={setTeamPage}
          />
        </div>
      )}

      {/* ================================================= */}
      {/* REQUEST TYPES                                      */}
      {/* ================================================= */}

      {activeTab === "Request Types" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Request Type Management</h2>
              <p className="text-sm text-muted-foreground">
                Manage request categories and assign each to a support team.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-sm text-muted-foreground">
                Total request types:{" "}
                <span className="font-semibold text-foreground">{requestTypes.length}</span>
              </div>
              <Button
                size="sm"
                onClick={handleOpenAddRequestType}
                disabled={teamLoading || !!teamError || !teams.some((team) => team.isActive)}
              >
                + Add Request Type
              </Button>
            </div>
          </div>

          {showRequestTypeModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">
                      {editingRequestType ? "Edit Request Type" : "Add New Request Type"}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Define the request type and its responsible support team.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseRequestTypeModal}
                    disabled={requestTypeSaving}
                    className="text-xl text-muted-foreground hover:text-foreground"
                  >
                    ×
                  </button>
                </div>

                <form onSubmit={handleSaveRequestType} className="mt-6 space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Request Type Name *</label>
                    <Input
                      required
                      placeholder="e.g. Hardware Issue"
                      value={requestTypeForm.name}
                      onChange={(event) =>
                        setRequestTypeForm({
                          ...requestTypeForm,
                          name: event.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Support Team *</label>
                    <select
                      required
                      value={requestTypeForm.teamId}
                      onChange={(event) =>
                        setRequestTypeForm({
                          ...requestTypeForm,
                          teamId: event.target.value,
                        })
                      }
                      disabled={teamLoading || !!teamError}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
                    >
                      <option value="">
                        {teamLoading
                          ? "Loading teams..."
                          : teamError
                            ? "Unable to load teams"
                            : "Select support team"}
                      </option>
                      {teams
                        .filter((team) => team.isActive)
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map((team) => {
                          const department = departments.find(
                            (item) => item.id === team.departmentId,
                          );
                          return (
                            <option key={team.id} value={team.id}>
                              {team.name}
                              {department ? ` — ${department.name}` : ""}
                            </option>
                          );
                        })}
                    </select>
                    {teamError && <p className="text-xs text-destructive">{teamError}</p>}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Description</label>
                    <textarea
                      rows={3}
                      placeholder="Describe when this request type should be used"
                      value={requestTypeForm.description}
                      onChange={(event) =>
                        setRequestTypeForm({
                          ...requestTypeForm,
                          description: event.target.value,
                        })
                      }
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex justify-end gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCloseRequestTypeModal}
                      disabled={requestTypeSaving}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        requestTypeSaving ||
                        teamLoading ||
                        !!teamError ||
                        !teams.some((team) => team.isActive)
                      }
                    >
                      {requestTypeSaving
                        ? "Saving..."
                        : editingRequestType
                          ? "Save Changes"
                          : "Save Request Type"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {requestTypeLoading && (
            <div className="rounded-lg border border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Loading request types...
            </div>
          )}

          {!requestTypeLoading && requestTypeError && (
            <div className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">
              <p>{requestTypeError}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={fetchRequestTypes}>
                Retry
              </Button>
            </div>
          )}

          {!requestTypeLoading && !requestTypeError && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="border-b border-border text-left">
                    <th className="px-4 py-3 font-medium">Request Type</th>
                    <th className="px-4 py-3 font-medium">Support Team</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRequestTypes.map((requestType) => (
                      <tr
                        key={requestType.id}
                        className="border-b border-border last:border-0 hover:bg-muted/30"
                      >
                        <td className="px-4 py-3 font-medium">{requestType.name}</td>
                        <td className="px-4 py-3">{requestType.teamName}</td>
                        <td className="px-4 py-3">{requestType.departmentName || "—"}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {requestType.description || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-1 text-xs ${
                              requestType.isActive
                                ? "border-green-500/30 text-green-600"
                                : "border-border text-muted-foreground"
                            }`}
                          >
                            {requestType.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditRequestType(requestType)}
                            >
                              Edit
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleToggleRequestTypeStatus(requestType)}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                requestType.isActive ? "bg-primary" : "bg-muted"
                              }`}
                              title={
                                requestType.isActive
                                  ? "Deactivate request type"
                                  : "Activate request type"
                              }
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  requestType.isActive ? "translate-x-6" : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  {requestTypes.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                        No request types found. Click Add Request Type to create your first one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            currentPage={requestTypePage}
            totalItems={requestTypes.length}
            onPageChange={setRequestTypePage}
          />
        </div>
      )}
    </div>
  );
}
