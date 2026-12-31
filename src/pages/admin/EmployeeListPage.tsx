import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Search,
  User,
  RefreshCw,
  Filter,
  XCircle,
  Briefcase,
  UserCheck,
} from "lucide-react";

type Employee = {
  userid: number;
  name: string;
  credential: string;
  role: string;
  branch_id: number | null;
};

type UserContext = {
  role: string;
  credential: string;
};

function EmployeeList() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [filteredEmployees, setFilteredEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("");
  const [user, setUser] = useState<{
    userId: number;
    displayName: string;
    role: string;
    credential: string;
  } | null>(null);
  const [reassignModal, setReassignModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null
  );
  const [newRole, setNewRole] = useState("");
  const [submitMessage, setSubmitMessage] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const uniqueRoles = Array.from(new Set(employees.map((emp) => emp.role)));

  const availableRoles = [
    "branch marketing staff",
    "branch operational staff",
    "chef",
    "waiter",
    "cashier",
    "delivery personnel",
    "supplier",
  ];

  const ceoOnlyRoles = [
    "corporate hr officer",
    "branch hr officer",
    "branch manager",
  ];

  useEffect(() => {
    const stored = localStorage.getItem("loggedUser");
    if (stored) {
      const parsed = JSON.parse(stored);
      setUser(parsed);
      fetchEmployees(parsed);
    }
  }, []);

  const fetchEmployees = async (currentUser: any) => {
    setIsLoading(true);
    setError(null);
    try {
      const userContext: UserContext = {
        role: currentUser.role,
        credential: currentUser.credential,
      };

      const response = await invoke<Employee[]>("get_employee_list", {
        userContext,
      });

      setEmployees(response);
      setFilteredEmployees(response);
    } catch (err) {
      setError(`Failed to load employees: ${err}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let results = [...employees];

    if (selectedRole) {
      results = results.filter((emp) => emp.role === selectedRole);
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      results = results.filter(
        (emp) =>
          emp.name.toLowerCase().includes(term) ||
          emp.credential.toLowerCase().includes(term)
      );
    }

    setFilteredEmployees(results);
  }, [searchTerm, selectedRole, employees]);

  const handleRefresh = () => {
    if (user) {
      fetchEmployees(user);
    }
  };

  const handleReassign = (employee: Employee) => {
    setSelectedEmployee(employee);
    setNewRole(employee.role);
    setReassignModal(true);
  };

  const submitReassignment = async () => {
    if (!selectedEmployee || !user) return;

    try {
      setSubmitMessage(null);
      const userContext: UserContext = {
        role: user.role,
        credential: user.credential,
      };

      const reassignRequest = {
        target_credential: selectedEmployee.credential,
        new_role: newRole,
      };

      const response = await invoke<{
        success: boolean;
        message: string;
      }>("reassign_employee", {
        userContext,
        reassignRequest,
      });

      if (response.success) {
        setSubmitMessage({
          type: "success",
          message: response.message,
        });
        fetchEmployees(user);
        setTimeout(() => {
          setReassignModal(false);
          setSubmitMessage(null);
        }, 2000);
      } else {
        setSubmitMessage({
          type: "error",
          message: response.message,
        });
      }
    } catch (err) {
      setSubmitMessage({
        type: "error",
        message: `Failed to reassign employee: ${err}`,
      });
    }
  };

  if (
    !user ||
    (user.role !== "ceo" &&
      user.role !== "corporate hr officer" &&
      user.role !== "branch hr officer")
  ) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh]">
        <XCircle size={48} className="text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-gray-800">Access Denied</h1>
        <p className="text-gray-600 mt-2">
          You don't have permission to view this page.
        </p>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-13">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold flex items-center text-red-600">
          <User className="mr-2 " /> Employee Management
        </h1>
        <button
          onClick={handleRefresh}
          className="flex items-center px-3 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
        >
          <RefreshCw size={16} className="mr-2" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex-1 relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="text-gray-400" size={18} />
          </div>
          <input
            type="text"
            placeholder="Search employees by name or credential..."
            className="pl-10 w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="w-full md:w-64">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Filter className="text-gray-400" size={18} />
            </div>
            <select
              className="pl-10 w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
            >
              <option value="">All Roles</option>
              {uniqueRoles.map((role) => (
                <option key={role} value={role}>
                  {role.charAt(0).toUpperCase() + role.slice(1)}
                </option>
              ))}
            </select>
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <Briefcase className="text-gray-400" size={18} />
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      ) : (
        <>
          <div className="bg-white shadow-md rounded-lg overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Employee ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Credential
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Branch ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-4 whitespace-nowrap text-center text-gray-500"
                    >
                      No employees found
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((employee) => (
                    <tr key={employee.userid} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {employee.userid}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {employee.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {employee.credential}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                          {employee.role}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {employee.branch_id !== null
                          ? employee.branch_id
                          : "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => handleReassign(employee)}
                          className="text-indigo-600 hover:text-indigo-900 flex items-center"
                        >
                          <UserCheck size={16} className="mr-1" />
                          Reassign
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 text-sm text-gray-500">
            Showing {filteredEmployees.length} of {employees.length} employees
          </div>
        </>
      )}

      {reassignModal && selectedEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">
              Reassign Employee: {selectedEmployee.name}
            </h2>

            <div className="mb-4">
              <label className="block text-gray-700 text-sm font-bold mb-2">
                Current Role
              </label>
              <div className="px-3 py-2 bg-gray-100 rounded-md">
                {selectedEmployee.role}
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-gray-700 text-sm font-bold mb-2">
                New Role
              </label>
              <select
                className="w-full appearance-none p-2 border rounded-md bg-white text-gray-700 focus:ring-2 focus:ring-red-400 focus:outline-none"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
              >
                {availableRoles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
                {user?.role === "ceo" &&
                  ceoOnlyRoles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
              </select>
            </div>

            {submitMessage && (
              <div
                className={`p-3 rounded-md mb-4 ${
                  submitMessage.type === "success"
                    ? "bg-green-100 text-green-700"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {submitMessage.message}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setReassignModal(false)}
                className="px-4 py-2 bg-gray-300 text-gray-800 rounded-md hover:bg-gray-400"
              >
                Cancel
              </button>
              <button
                onClick={submitReassignment}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Confirm Reassignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EmployeeList;
