import React, { useState, useEffect } from "react";
import { core } from "@tauri-apps/api";
import { parseISO, format } from "date-fns";

interface Job {
  jobid: number;
  position: string;
  description: string;
  branchid: string | null;
  branch_name?: string;
  createdat: string;
}

const JobListPage: React.FC = () => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [appliedJobs, setAppliedJobs] = useState<number[]>([]);
  const [expandedJob, setExpandedJob] = useState<number | null>(null);

  const loggedUser = JSON.parse(localStorage.getItem("loggedUser") || "{}");
  const isLoggedIn = !!loggedUser.user_id;

  useEffect(() => {
    fetchAvailableJobs();
    if (isLoggedIn) {
      fetchUserApplications();
    }
  }, []);

  const fetchAvailableJobs = async () => {
    try {
      setLoading(true);
      const jobsData = await core.invoke<any>("get_all_jobs", {
        userId: loggedUser.user_id,
      });

      if (jobsData.status === "success") {
        setJobs(jobsData.data);
      } else {
        setError("Failed to load job listings");
      }
      setLoading(false);
    } catch (err) {
      console.error("Error fetching jobs:", err);
      setError("Failed to load job listings");
      setLoading(false);
    }
  };

  const fetchUserApplications = async () => {
    try {
      const applications = await core.invoke<{ jobId: number }[]>(
        "get_user_applications",
        {
          userId: loggedUser.user_id,
        }
      );

      setAppliedJobs(applications.map((app) => app.jobId));
    } catch (err) {
      console.error("Error fetching user applications:", err);
    }
  };

  const handleApply = async (jobId: number) => {
    if (!isLoggedIn) {
      alert("Please log in to apply for jobs");
      window.location.href = "/login";
      return;
    }

    try {
      await core.invoke("apply_for_job", {
        jobId,
        userId: loggedUser.user_id,
      });

      setAppliedJobs([...appliedJobs, jobId]);
      alert("Application submitted successfully!");
    } catch (err) {
      console.error("Error applying for job:", err);
      alert("Failed to submit application");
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
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2 text-red-600">
          Career Opportunities at YoshiKoya
        </h1>
        <p className="text-gray-600">
          Join our team and be part of something special!
        </p>
      </div>

      {jobs.length === 0 ? (
        <div className="bg-gray-100 p-8 text-center rounded-md">
          <p className="text-gray-500">
            No job openings available at the moment. Please check back later.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {jobs.map((job) => (
            <div
              key={job.jobid}
              className="bg-white rounded-lg shadow-md overflow-hidden"
            >
              <div className="p-6">
                <div className="flex justify-between items-start">
                  <div>
                    <h2 className="text-xl font-semibold mb-2">
                      {job.position}
                    </h2>
                    <p className="text-gray-500 text-sm mb-2">
                      {job.branch_name || "Corporate"} • Posted{" "}
                      {formatDate(job.createdat)}
                    </p>
                  </div>
                  <button
                    className={`px-4 py-2 rounded-md ${
                      appliedJobs.includes(job.jobid)
                        ? "bg-green-100 text-green-700 cursor-default"
                        : "bg-blue-500 blue-hover text-white"
                    }`}
                    onClick={() => handleApply(job.jobid)}
                    disabled={appliedJobs.includes(job.jobid)}
                  >
                    {appliedJobs.includes(job.jobid) ? "Applied" : "Apply Now"}
                  </button>
                </div>

                {expandedJob === job.jobid ? (
                  <div className="mt-4">
                    <p className="text-gray-700 whitespace-pre-line">
                      {job.description}
                    </p>
                    <button
                      className="text-blue-500 mt-2 text-sm"
                      onClick={() => setExpandedJob(null)}
                    >
                      Show Less
                    </button>
                  </div>
                ) : (
                  <div className="mt-4">
                    <p className="text-gray-700">
                      {job.description.length > 150
                        ? `${job.description.substring(0, 150)}...`
                        : job.description}
                    </p>
                    {job.description.length > 150 && (
                      <button
                        className="text-blue-500 mt-2 text-sm"
                        onClick={() => setExpandedJob(job.jobid)}
                      >
                        Read More
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default JobListPage;
