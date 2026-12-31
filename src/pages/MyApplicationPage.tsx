import React, { useState, useEffect } from "react";
import { core } from "@tauri-apps/api";
import { parseISO, format } from "date-fns";

interface Application {
  applicationid: number;
  jobid: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submittedat: string;
  job_position: string;
  branch_name?: string;
}

const MyApplicationPage: React.FC = () => {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loggedUser = JSON.parse(localStorage.getItem("loggedUser") || "{}");
  const isLoggedIn = !!loggedUser.user_id;

  useEffect(() => {
    if (!isLoggedIn) {
      setError("Please log in to view your applications");
      setLoading(false);
      return;
    }

    fetchUserApplications();
  }, []);

  const fetchUserApplications = async () => {
    try {
      setLoading(true);
      const response = await core.invoke<{
        status: string;
        data: Application[];
      }>("get_applications", {
        userId: loggedUser.user_id,
      });

      if (response.status === "success") {
        setApplications(response.data);
      } else {
        setError("Failed to load applications data");
      }
      setLoading(false);
    } catch (err) {
      console.error("Error fetching applications:", err);
      setError("Failed to load your applications");
      setLoading(false);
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

  if (!isLoggedIn) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4">
          <p>Please log in to view your applications</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4">
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-13 py-13">
      <h1 className="text-3xl font-bold mb-6 text-red-600">
        My Job Applications
      </h1>

      {applications.length === 0 ? (
        <div className="bg-gray-100 p-8 text-center rounded-md">
          <p className="text-gray-500">You haven't applied for any jobs yet.</p>
          <button
            className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-md blue-hover"
            onClick={() => (window.location.href = "/job-list")}
          >
            Browse Job Openings
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full bg-white border rounded-lg">
            <thead>
              <tr className="bg-gray-100">
                <th className="py-2 px-4 border-b text-left">Position</th>
                <th className="py-2 px-4 border-b text-left">Branch</th>
                <th className="py-2 px-4 border-b text-left">Submitted Date</th>
                <th className="py-2 px-4 border-b text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr
                  key={application.applicationid}
                  className="hover:bg-gray-50"
                >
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
                          application.status === "PENDING"
                            ? "bg-yellow-100 text-yellow-800"
                            : application.status === "APPROVED"
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                        }`}
                    >
                      {application.status.charAt(0).toUpperCase() +
                        application.status.slice(1)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 text-sm text-gray-600">
            <p>
              Note: If your application is approved, you will receive employee
              credentials via the notification system.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyApplicationPage;
