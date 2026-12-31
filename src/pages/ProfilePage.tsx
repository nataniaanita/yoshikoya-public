import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { Eye, EyeOff } from "lucide-react";

function ProfilePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<{
    user_id: number;
    role: string;
    credential: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [profilePicture, setProfilePicture] = useState<string | null>(null);
  const [newProfilePicture, setNewProfilePicture] = useState<File | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("loggedUser");
    if (stored) {
      const parsed = JSON.parse(stored);
      console.log("Stored user:", parsed);
      setUser(parsed);
    } else {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    if (!user) return;
    fetchUserProfile(user.user_id);
  }, [user]);

  const fetchUserProfile = async (userid: number) => {
    try {
      const res = await invoke<{ status: string; data?: any }>(
        "get_user_profile",
        {
          userid,
        }
      );

      console.log("User profile fetched:", res);

      const buffer = res.data?.profilepicture;

      if (buffer && Array.isArray(buffer)) {
        const base64 = `data:image/jpeg;base64,${btoa(
          String.fromCharCode(...buffer)
        )}`;
        setProfilePicture(base64);
      } else {
        console.warn("No profile picture found in response");
        setProfilePicture(null);
      }
    } catch (err) {
      console.error("Failed to fetch user profile:", err);
      setProfilePicture(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setErrorMessage("");

    try {
      if (!user?.credential) {
        setErrorMessage("No user is logged in.");
        return;
      }

      if (!currentPassword) {
        setErrorMessage("Current password is required.");
        return;
      }

      if (!newPassword) {
        setErrorMessage("New password is required.");
        return;
      }

      const result = await invoke<{
        status: string;
        data?: string;
        message?: string;
      }>("change_password", {
        credential: user?.credential,
        currentPassword,
        newPassword,
      });

      console.log("Password change result:", result);

      if (result.status === "success") {
        setMessage(result.data || "Password successfully updated.");
        setCurrentPassword("");
        setNewPassword("");
      } else if (result.status === "error") {
        setErrorMessage(result.message || "Error changing password.");
      }
    } catch (err: any) {
      console.error("Password change error:", err);
      setErrorMessage(err.toString() || "Failed to update password.");
    }
  };

  const handleUpdateProfilePicture = async () => {
    if (!user || !newProfilePicture) return;

    try {
      const buffer = await newProfilePicture.arrayBuffer();
      const byteArray = Array.from(new Uint8Array(buffer));

      console.log("Updating profile picture for user ID:", user.user_id);

      const result = await invoke<{
        status: string;
        data?: any;
        message?: string;
      }>("update_profile_picture", {
        userid: user?.user_id,
        picture: byteArray,
      });

      console.log("Profile picture update result:", result);

      if (result.status === "success") {
        setMessage("Profile picture updated successfully!");
        setNewProfilePicture(null);
        (document.getElementById("uploadInput") as HTMLInputElement).value = "";

        fetchUserProfile(user.user_id);
      } else {
        setErrorMessage(result.message || "Failed to update picture.");
      }
    } catch (err: any) {
      console.error("Failed to update profile picture:", err);
      setErrorMessage(err.toString() || "Failed to update profile picture.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-6 py-16">
      <div className="bg-white shadow-2xl rounded-2xl p-10 w-full max-w-md border border-gray-100">
        <h1 className="text-3xl font-bold text-center text-red-600">
          My Profile
        </h1>
        <br />
        {user && (
          <div className="flex flex-col gap-2.5 text-center">
            <img
              src={
                profilePicture ||
                "https://eu.ui-avatars.com/api/?name=John+Doe&size=250"
              }
              alt="Profile"
              className="w-24 h-24 rounded-full mx-auto border shadow object-cover cursor-pointer"
              onClick={() => document.getElementById("uploadInput")?.click()}
            />
            <input
              id="uploadInput"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setNewProfilePicture(file);
              }}
            />
            <p className="text-sm text-gray-600">
              {newProfilePicture
                ? "New picture selected"
                : "Click image to change"}
            </p>
            <button
              onClick={handleUpdateProfilePicture}
              className={`w-full py-2 rounded-md text-white font-semibold transition ${
                newProfilePicture
                  ? "bg-blue-600 blue-hover"
                  : "bg-gray-400 cursor-not-allowed"
              }`}
              disabled={!newProfilePicture}
            >
              Update Profile Picture
            </button>

            <div className="text-left mt-4 space-y-1">
              <p>
                <span className="font-semibold text-gray-700">Credential:</span>{" "}
                {user.credential}
              </p>
              <p>
                <span className="font-semibold text-gray-700">Role:</span>{" "}
                {user.role}
              </p>
            </div>
          </div>
        )}
        <br />
        <form onSubmit={handleChangePassword} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-gray-800">
            Change Password
          </h2>

          <div className="relative">
            <input
              type={showCurrentPassword ? "text" : "password"}
              className="w-full border border-gray-300 px-4 py-2 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-red-400 pr-10"
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowCurrentPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
              aria-label={
                showCurrentPassword ? "Hide password" : "Show password"
              }
            >
              {showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <div className="relative">
            <input
              type={showNewPassword ? "text" : "password"}
              className="w-full border border-gray-300 px-4 py-2 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-red-400 pr-10"
              placeholder="New password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
              aria-label={showNewPassword ? "Hide password" : "Show password"}
            >
              {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <button
            type="submit"
            className="w-full bg-red-600 text-white py-2 rounded-md font-semibold global-hover transition my-3"
          >
            Update Password
          </button>
        </form>
        {message && (
          <p className="text-sm text-center text-green-600 font-medium">
            {message}
          </p>
        )}
        {errorMessage && (
          <p className="text-sm text-center text-red-600 font-medium">
            {errorMessage}
          </p>
        )}
        <button
          className="text-sm text-blue-600 hover:underline block mx-auto"
          onClick={() => navigate("/")}
        >
          ← Back to Home
        </button>
      </div>
    </div>
  );
}

export default ProfilePage;
