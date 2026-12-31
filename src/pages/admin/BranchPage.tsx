import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type Branch = {
  branch_id: number;
  name: string;
  status: string;
};

type BranchHour = {
  hour_id: number;
  branch_id: number;
  day_of_week: string;
  open_time: string;
  close_time: string;
  is_closed: boolean;
};

type BranchWithHours = {
  branch: Branch;
  hours: BranchHour[];
};

type BranchHourInput = {
  day_of_week: string;
  open_time: string;
  close_time: string;
  is_closed: boolean;
};

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function BranchPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchHours, setBranchHours] = useState<Map<number, BranchHour[]>>(
    new Map()
  );
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdatingHours, setIsUpdatingHours] = useState<number | null>(null);
  const [expandedBranch, setExpandedBranch] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [defaultHours, setDefaultHours] = useState<BranchHourInput[]>(
    DAYS_OF_WEEK.map((day) => ({
      day_of_week: day,
      open_time: "08:00",
      close_time: "20:00",
      is_closed: false,
    }))
  );

  const fetchBranches = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invoke<{ status: string; data: Branch[] }>(
        "get_all_branches"
      );
      setBranches(res.data);

      const hoursMap = new Map<number, BranchHour[]>();
      for (const branch of res.data) {
        try {
          const hoursRes = await invoke<{
            status: string;
            data: BranchWithHours;
          }>("get_branch_with_hours", { branchId: branch.branch_id });
          hoursMap.set(branch.branch_id, hoursRes.data.hours);
        } catch (err) {
          console.error(
            `Failed to fetch hours for branch ${branch.branch_id}`,
            err
          );
        }
      }
      setBranchHours(hoursMap);
    } catch (err) {
      console.error("Failed to fetch branches", err);
      setError("Failed to load branches. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      setError("Branch name is required.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await invoke("create_branch", {
        name,
        hours: defaultHours,
      });
      setName("");
      setSuccessMessage("Branch created successfully!");
      fetchBranches();
    } catch (err) {
      console.error("Failed to create branch", err);
      setError("Failed to create branch. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = async (branchId: number) => {
    setError(null);
    setSuccessMessage(null);
    try {
      await invoke("close_branch", { branchId });
      setSuccessMessage("Branch closed successfully!");
      fetchBranches();
    } catch (err) {
      console.error("Failed to close branch", err);
      setError("Failed to close branch. Please try again.");
    }
  };

  const handleHoursChange = (
    index: number,
    field: keyof BranchHourInput,
    value: string | boolean
  ) => {
    setDefaultHours((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]: value,
      };
      return updated;
    });
  };

  const handleUpdateHours = async (branchId: number) => {
    setIsUpdatingHours(branchId);
    setError(null);
    setSuccessMessage(null);

    const currentHours = branchHours.get(branchId) || [];

    // Ensure all days of the week are included
    const hoursInput: BranchHourInput[] = DAYS_OF_WEEK.map((day) => {
      const existingHour = currentHours.find((h) => h.day_of_week === day);
      return {
        day_of_week: day,
        open_time: existingHour ? formatTime(existingHour.open_time) : "08:00",
        close_time: existingHour
          ? formatTime(existingHour.close_time)
          : "20:00",
        is_closed: existingHour ? existingHour.is_closed : false,
      };
    });

    try {
      await invoke("update_branch_hours", {
        branchId,
        hours: hoursInput,
      });
      setSuccessMessage("Branch hours updated successfully!");
      fetchBranches();
    } catch (err) {
      console.error("Failed to update branch hours", err);
      setError("Failed to update branch hours. Please try again.");
    } finally {
      setIsUpdatingHours(null);
    }
  };

  const formatTime = (timeStr: string): string => {
    const match = timeStr.match(/(\d{1,2}):(\d{2})/);
    if (match) {
      const [_, hours, minutes] = match;
      return `${hours.padStart(2, "0")}:${minutes.padStart(2, "0")}`;
    }
    return "00:00";
  };

  const displayTime = (timeStr: string): string => {
    const time = formatTime(timeStr);
    const [hours, minutes] = time.split(":").map(Number);

    const period = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${minutes.toString().padStart(2, "0")} ${period}`;
  };

  const toggleExpansion = (branchId: number) => {
    setExpandedBranch((prev) => (prev === branchId ? null : branchId));
  };

  const updateBranchHourLocal = (
    branchId: number,
    index: number,
    field: keyof BranchHour,
    value: any
  ) => {
    setBranchHours((prev) => {
      const current = new Map(prev);
      const hours = [...(current.get(branchId) || [])];

      hours[index] = {
        ...hours[index],
        [field]: value,
      };

      current.set(branchId, hours);
      return current;
    });
  };

  useEffect(() => {
    fetchBranches();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-6 text-red-600">
          Branch Management
        </h1>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <p>{error}</p>
          </div>
        )}
        {successMessage && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
            <p>{successMessage}</p>
          </div>
        )}

        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4 text-gray-700">
            Create New Branch
          </h2>

          <div className="mb-4">
            <label className="block text-gray-700 mb-2">Branch Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter branch name"
              className="border px-4 py-2 rounded shadow-sm w-full"
            />
          </div>

          <div className="mb-6">
            <h3 className="text-lg font-medium mb-3 text-gray-700">
              Default Operational Hours
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {defaultHours.map((hour, idx) => (
                <div key={idx} className="border rounded-md p-3 bg-gray-50">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium">{hour.day_of_week}</span>
                    <label className="inline-flex items-center cursor-pointer">
                      <span className="mr-2 text-sm text-gray-700">Closed</span>
                      <input
                        type="checkbox"
                        checked={hour.is_closed}
                        onChange={(e) =>
                          handleHoursChange(idx, "is_closed", e.target.checked)
                        }
                        className="form-checkbox h-4 w-4 text-red-600 transition duration-150 ease-in-out"
                      />
                    </label>
                  </div>

                  {!hour.is_closed && (
                    <div className="flex gap-2 items-center">
                      <div className="flex-1">
                        <label className="block text-xs text-gray-600 mb-1">
                          Open
                        </label>
                        <input
                          type="time"
                          value={hour.open_time}
                          onChange={(e) =>
                            handleHoursChange(idx, "open_time", e.target.value)
                          }
                          className="border px-2 py-1 rounded text-sm w-full"
                          disabled={hour.is_closed}
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-xs text-gray-600 mb-1">
                          Close
                        </label>
                        <input
                          type="time"
                          value={hour.close_time}
                          onChange={(e) =>
                            handleHoursChange(idx, "close_time", e.target.value)
                          }
                          className="border px-2 py-1 rounded text-sm w-full"
                          disabled={hour.is_closed}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={handleCreate}
            disabled={isSubmitting || !name.trim()}
            className={`${
              isSubmitting || !name.trim()
                ? "bg-blue-300"
                : "bg-blue-600 hover:bg-blue-700"
            } text-white px-6 py-2 rounded font-medium transition`}
          >
            {isSubmitting ? "Creating..." : "Create Branch"}
          </button>
        </div>

        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-700">
            Branch List
          </h2>

          {loading ? (
            <div className="text-center py-8">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-gray-300 border-t-blue-600 mb-2"></div>
              <p className="text-gray-600">Loading branches...</p>
            </div>
          ) : branches.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No branches available.
            </div>
          ) : (
            <div className="space-y-6">
              {branches.map((branch) => (
                <div
                  key={branch.branch_id}
                  className={`border rounded-lg overflow-hidden my-6 ${
                    branch.status === "active"
                      ? "border-green-200"
                      : "border-gray-200"
                  }`}
                >
                  <div
                    className={`p-4 ${
                      branch.status === "active" ? "bg-green-50" : "bg-gray-50"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex flex-col">
                        <h3 className="text-lg font-semibold text-gray-800">
                          {branch.name}
                        </h3>
                        <span
                          className={`text-sm mt-1 px-2 py-1 rounded w-fit ${
                            branch.status === "active"
                              ? "bg-green-100 text-green-800"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          Status: {branch.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {branch.status.trim().toLowerCase() === "active" && (
                          <button
                            onClick={() => toggleExpansion(branch.branch_id)}
                            className="text-blue-600 underline text-sm"
                          >
                            {expandedBranch === branch.branch_id
                              ? "Hide Hours"
                              : "View Hours"}
                          </button>
                        )}

                        {branch.status.trim().toLowerCase() === "active" && (
                          <button
                            onClick={() => handleClose(branch.branch_id)}
                            className="text-sm bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
                          >
                            Close Branch
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {expandedBranch === branch.branch_id && (
                    <div className="p-4 border-t border-gray-200">
                      <h4 className="font-medium mb-3">Operational Hours</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        {(branchHours.get(branch.branch_id) || []).map(
                          (hour, idx) => (
                            <div
                              key={idx}
                              className="border rounded-md p-3 bg-gray-50"
                            >
                              <div className="flex justify-between items-center mb-2">
                                <span className="font-medium">
                                  {hour.day_of_week}
                                </span>
                                <label className="inline-flex items-center cursor-pointer">
                                  <span className="mr-2 text-sm text-gray-700">
                                    Closed
                                  </span>
                                  <input
                                    type="checkbox"
                                    checked={hour.is_closed}
                                    onChange={(e) =>
                                      updateBranchHourLocal(
                                        branch.branch_id,
                                        idx,
                                        "is_closed",
                                        e.target.checked
                                      )
                                    }
                                    className="form-checkbox h-4 w-4 text-red-600"
                                  />
                                </label>
                              </div>

                              {!hour.is_closed && (
                                <div className="flex gap-2 items-center">
                                  <div className="flex-1">
                                    <label className="block text-xs text-gray-600 mb-1">
                                      Open
                                    </label>
                                    <input
                                      type="time"
                                      value={formatTime(hour.open_time)}
                                      onChange={(e) =>
                                        updateBranchHourLocal(
                                          branch.branch_id,
                                          idx,
                                          "open_time",
                                          e.target.value
                                        )
                                      }
                                      className="border px-2 py-1 rounded text-sm w-full"
                                      disabled={hour.is_closed}
                                    />
                                  </div>
                                  <div className="flex-1">
                                    <label className="block text-xs text-gray-600 mb-1">
                                      Close
                                    </label>
                                    <input
                                      type="time"
                                      value={formatTime(hour.close_time)}
                                      onChange={(e) =>
                                        updateBranchHourLocal(
                                          branch.branch_id,
                                          idx,
                                          "close_time",
                                          e.target.value
                                        )
                                      }
                                      className="border px-2 py-1 rounded text-sm w-full"
                                      disabled={hour.is_closed}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        )}
                      </div>

                      <button
                        onClick={() => handleUpdateHours(branch.branch_id)}
                        disabled={isUpdatingHours === branch.branch_id}
                        className={`${
                          isUpdatingHours === branch.branch_id
                            ? "bg-blue-300"
                            : "bg-blue-600 hover:bg-blue-700"
                        } text-white px-4 py-2 rounded text-sm transition`}
                      >
                        {isUpdatingHours === branch.branch_id
                          ? "Updating..."
                          : "Update Hours"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default BranchPage;
