import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PlusIcon, TrashIcon, CheckIcon, XIcon } from "lucide-react";
import { parseISO, format } from "date-fns";
import DeleteConfirmModal from "../../components/DeleteConfirmModal";

interface Job {
  jobid: number;
  position: string;
  description: string;
  branchid: number | null;
  branch_name?: string;
  createdat: string;
  isactive: boolean;
}

interface Application {
  applicationid: number;
  jobid: number;
  job_position: string;
  userid: number;
  user_name: string;
  status: string;
  submittedat: string;
  branchid: number | null;
  branch_name: string | null;
}

const JobManagementPage: React.FC = () => {
  const loggedUser = JSON.parse(localStorage.getItem("loggedUser") || "{}");
  const userRole = loggedUser.role?.toLowerCase() || "";

  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [activeTab, setActiveTab] = useState<"jobs" | "applications">("jobs");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newJob, setNewJob] = useState({
    position: "",
    description: "",
    branchId: "",
  });
  const [branches, setBranches] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [jobToDelete, setJobToDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);

  const hasHRPermissions = [
    "ceo",
    "corporate hr officer",
    "branch hr officer",
  ].includes(userRole.toLowerCase());

  useEffect(() => {
    if (!hasHRPermissions) {
      setError("You do not have permission to access this page");
      setLoading(false);
      return;
    }

    fetchJobs();
    fetchApplications();
    fetchBranches();
  }, []);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const response = await invoke<any>("get_all_jobs", {
        userId: loggedUser.user_id,
      });

      if (response.status === "success" && response.data) {
        setJobs(response.data);
      } else {
        console.error("Error in response:", response);
        setError("Failed to load jobs");
      }
      setLoading(false);
    } catch (err) {
      console.error("Error fetching jobs:", err);
      setError("Failed to load jobs");
      setLoading(false);
    }
  };

  const fetchApplications = async () => {
    try {
      const response = await invoke<any>("get_applications", {
        userId: loggedUser.user_id,
      });

      if (response.status === "success" && response.data) {
        setApplications(response.data);
      } else {
        console.error("Error in applications response:", response);
        setError("Failed to load applications");
      }
    } catch (err) {
      console.error("Error fetching applications:", err);
      setError("Failed to load applications");
    }
  };

  const fetchBranches = async () => {
    try {
      const response = await invoke<any>("get_all_branches");
      if (response.status === "success" && response.data) {
        setBranches(
          response.data.map((branch: any) => ({
            id: branch.branchid || branch.branch_id,
            name: branch.name,
          }))
        );
      }
    } catch (err) {
      console.error("Error fetching branches:", err);
      setError("Failed to load branches");
    }
  };

  const handleCreateJob = async () => {
    try {
      if (!newJob.position || !newJob.description) {
        console.log("Please fill in all required fields");
        return;
      }

      const response = await invoke<any>("create_job", {
        userId: loggedUser.user_id,
        jobData: {
          position: newJob.position,
          description: newJob.description,
          branch_id: newJob.branchId ? parseInt(newJob.branchId) : null,
        },
      });

      if (response.status === "success") {
        setIsCreateModalOpen(false);
        setNewJob({ position: "", description: "", branchId: "" });
        fetchJobs();
      } else {
        console.log(response.message || "Failed to create job");
      }
    } catch (err) {
      console.error("Error creating job:", err);
      console.log("Failed to create job");
    }
  };

  const handleApproveApplication = async (applicationId: number) => {
    try {
      await invoke("approve_applicant", {
        userId: loggedUser.user_id,
        applicationId,
      });

      await fetchApplications();
      console.log(
        "Application approved, other pending applications rejected by backend"
      );
    } catch (err) {
      console.error("Error approving application:", err);
      console.log("Failed to process application approval");
    }
  };

  const handleRejectApplication = async (applicationId: number) => {
    try {
      await invoke("reject_applicant", {
        userId: loggedUser.user_id,
        applicationId,
      });

      await fetchApplications();
    } catch (err) {
      console.error("Error rejecting application:", err);
      console.log("Failed to reject application");
    }
  };

  const confirmDeleteJob = async () => {
    if (!jobToDelete) return;

    try {
      await invoke("delete_job", {
        userId: loggedUser.user_id,
        jobId: jobToDelete.id,
      });
      fetchJobs();
      setIsDeleteModalOpen(false);
      setJobToDelete(null);
    } catch (err) {
      console.error("Error deleting job:", err);
      console.log("Failed to delete job");
    }
  };

  const formatDate = (dateString: string) => {
    try {
      const parsedDate = parseISO(dateString);
      return format(parsedDate, "dd MMMM yyyy");
    } catch (error) {
      console.error("Error parsing date:", error);
      return "Invalid Date";
    }
  };

  const hasAcceptedApplication = (userId: number) => {
    return applications.some(
      (app) => app.userid === userId && app.status.toUpperCase() === "APPROVED"
    );
  };

  if (!hasHRPermissions) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div
          className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4"
          role="alert"
        >
          <p>You do not have permission to access this page.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-red-500"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-13 py-13">
      <h1 className="text-3xl font-bold mb-6 text-red-600">
        Human Resources Management
      </h1>

      <div className="flex border-b mb-6">
        <button
          className={`px-4 py-2 mr-2 ${activeTab === "jobs" ? "border-b-2 border-red-500 text-red-600" : "text-gray-500"}`}
          onClick={() => setActiveTab("jobs")}
        >
          Job Postings
        </button>
        <button
          className={`px-4 py-2 ${activeTab === "applications" ? "border-b-2 border-red-500 text-red-600" : "text-gray-500"}`}
          onClick={() => setActiveTab("applications")}
        >
          Applications
        </button>
      </div>

      {activeTab === "jobs" && (
        <div>
          <div className="flex justify-between items-center my-8">
            <h2 className="text-xl font-semibold">Job Postings</h2>
            <button
              className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-md flex items-center"
              onClick={() => setIsCreateModalOpen(true)}
            >
              <PlusIcon size={18} className="mr-1" /> Create Job
            </button>
          </div>

          {jobs.length === 0 ? (
            <div className="bg-gray-100 p-8 text-center rounded-md">
              <p className="text-gray-500">No job postings found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full bg-white border rounded-lg">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="py-2 px-4 border-b text-left">Position</th>
                    <th className="py-2 px-4 border-b text-left">
                      Description
                    </th>
                    <th className="py-2 px-4 border-b text-left">Branch</th>
                    <th className="py-2 px-4 border-b text-left">Created At</th>
                    <th className="py-2 px-4 border-b text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.jobid} className="hover:bg-gray-50">
                      <td className="py-2 px-4 border-b">{job.position}</td>
                      <td className="py-2 px-4 border-b">
                        {job.description.length > 50
                          ? `${job.description.substring(0, 50)}...`
                          : job.description}
                      </td>
                      <td className="py-2 px-4 border-b">
                        {job.branch_name || "Corporate"}
                      </td>
                      <td className="py-2 px-4 border-b">
                        {formatDate(job.createdat)}
                      </td>
                      <td className="py-2 px-4 border-b text-center">
                        <button
                          className="text-red-500 hover:text-red-700 mx-1"
                          onClick={() => {
                            setJobToDelete({
                              id: job.jobid,
                              name: job.position,
                            });
                            setIsDeleteModalOpen(true);
                          }}
                        >
                          <TrashIcon size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "applications" && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Job Applications</h2>

          {applications.length === 0 ? (
            <div className="bg-gray-100 p-8 text-center rounded-md">
              <p className="text-gray-500">No applications found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full bg-white border rounded-lg">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="py-2 px-4 border-b text-left">Applicant</th>
                    <th className="py-2 px-4 border-b text-left">Position</th>
                    <th className="py-2 px-4 border-b text-left">Branch</th>
                    <th className="py-2 px-4 border-b text-left">Submitted</th>
                    <th className="py-2 px-4 border-b text-left">Status</th>
                    <th className="py-2 px-4 border-b text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((application) => {
                    const isUserAccepted = hasAcceptedApplication(
                      application.userid
                    );

                    return (
                      <tr
                        key={application.applicationid}
                        className="hover:bg-gray-50"
                      >
                        <td className="py-2 px-4 border-b">
                          {application.user_name}
                        </td>
                        <td className="py-2 px-4 border-b">
                          {application.job_position}
                        </td>
                        <td className="py-2 px-4 border-b">
                          {application.branch_name || "Corporate"}
                        </td>
                        <td className="py-2 px-4 border-b">
                          {formatDate(application.submittedat)}
                        </td>
                        <td className="py-2 px-4 border-b">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium
                              ${
                                application.status.toUpperCase() === "PENDING"
                                  ? "bg-yellow-100 text-yellow-800"
                                  : application.status.toUpperCase() ===
                                      "APPROVED"
                                    ? "bg-green-100 text-green-800"
                                    : "bg-red-100 text-red-800"
                              }`}
                          >
                            {application.status.charAt(0).toUpperCase() +
                              application.status.slice(1).toLowerCase()}
                          </span>
                        </td>
                        <td className="py-2 px-4 border-b text-center">
                          {application.status.toUpperCase() === "PENDING" &&
                            !isUserAccepted && (
                              <>
                                <button
                                  className="bg-green-500 hover:bg-green-600 text-white p-1 rounded mx-1"
                                  onClick={() =>
                                    handleApproveApplication(
                                      application.applicationid
                                    )
                                  }
                                  title="Approve"
                                >
                                  <CheckIcon size={16} />
                                </button>
                                <button
                                  className="bg-red-500 hover:bg-red-600 text-white p-1 rounded mx-1"
                                  onClick={() =>
                                    handleRejectApplication(
                                      application.applicationid
                                    )
                                  }
                                  title="Reject"
                                >
                                  <XIcon size={16} />
                                </button>
                              </>
                            )}
                          {isUserAccepted && (
                            <span className="text-gray-500">
                              No actions available (Applicant already accepted)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">
              Create New Job Posting
            </h2>

            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Position*</label>
              <input
                type="text"
                className="w-full px-3 py-2 border rounded-md"
                value={newJob.position}
                onChange={(e) =>
                  setNewJob({ ...newJob, position: e.target.value })
                }
                placeholder="e.g. Chef, Waiter, Branch Manager"
              />
            </div>

            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Description*</label>
              <textarea
                className="w-full px-3 py-2 border rounded-md"
                value={newJob.description}
                onChange={(e) =>
                  setNewJob({ ...newJob, description: e.target.value })
                }
                placeholder="Job description and requirements"
                rows={4}
              />
            </div>

            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Branch</label>
              <select
                className="w-full appearance-none px-2 py-1.5 border rounded-md bg-white text-gray-700 focus:ring-2 focus:ring-red-400 focus:outline-none"
                value={newJob.branchId}
                onChange={(e) =>
                  setNewJob({ ...newJob, branchId: e.target.value })
                }
              >
                <option value="">Corporate (No specific branch)</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id.toString()}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-4">
              <button
                className="px-4 py-2 border rounded-md text-gray-700 hover:bg-gray-100"
                onClick={() => setIsCreateModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="px-4 py-2 bg-red-500 text-white rounded-md hover:bg-red-600"
                onClick={handleCreateJob}
              >
                Create Job
              </button>
            </div>
          </div>
        </div>
      )}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        name={jobToDelete?.name || ""}
        onConfirm={confirmDeleteJob}
        onCancel={() => {
          setIsDeleteModalOpen(false);
          setJobToDelete(null);
        }}
      />
    </div>
  );
};

export default JobManagementPage;
