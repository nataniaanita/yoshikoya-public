import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { core } from "@tauri-apps/api";
import { Eye, EyeOff } from "lucide-react";

function LoginPage() {
  const [credential, setCredential] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("customer");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      const result = await core.invoke<any>("login_user", {
        credential,
        password,
        role,
      });

      if (result.status === "success") {
        const user = result.data;

        console.log("user:", user);

        localStorage.setItem(
          "loggedUser",
          JSON.stringify({
            user_id: user.userid,
            displayName: user.name,
            role: user.role,
            credential: user.credential,
          })
        );

        window.location.href = "/";
      } else {
        setError(
          result.message || "Login failed. Please check your credentials."
        );
      }
    } catch (err: any) {
      setError("Something went wrong while logging in.");
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full my-8 bg-white p-8 rounded-lg shadow-md">
        <div className="text-center">
          <h2 className="mt-6 text-3xl font-bold text-gray-900">Login Page</h2>
        </div>
        <form className="mt-3 flex flex-col gap-2" onSubmit={handleLogin}>
          <div className="my-4">
            <div className="w-full my-2">
              <label className="text-sm font-medium text-gray-700 block mb-2">
                Select Role
              </label>
              <div className="flex rounded-md shadow-sm">
                <button
                  type="button"
                  onClick={() => setRole("customer")}
                  className={`w-1/2 py-2 px-4 text-sm font-medium rounded-l-md border border-r-0 focus:outline-none ${
                    role === "customer"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  Customer
                </button>
                <button
                  type="button"
                  onClick={() => setRole("staff")}
                  className={`w-1/2 py-2 px-4 text-sm font-medium rounded-r-md border border-l-0 focus:outline-none ${
                    role === "staff"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  Staff
                </button>
              </div>
            </div>

            <div className="relative my-2">
              <label
                htmlFor="credential"
                className="text-sm font-medium text-gray-700 block mb-2"
              >
                {role === "customer" ? "Email" : "Staff Code"}
              </label>
              <input
                id="credential"
                type="text"
                value={credential}
                onChange={(e) => setCredential(e.target.value)}
                placeholder={
                  role === "customer" ? "Enter your email" : "Enter staff code"
                }
                className="appearance-none rounded-md relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-red-500 focus:border-red-500"
                required
              />
            </div>

            <div className="relative my-2">
              <label
                htmlFor="password"
                className="text-sm font-medium text-gray-700 block mb-2"
              >
                Password
              </label>
              <div className="relative mt-1 rounded-md shadow-sm">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="appearance-none rounded-md relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-red-500 focus:border-red-500 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500 hover:text-gray-700"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
            >
              Login
            </button>
          </div>

          {error && (
            <div
              className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mt-4"
              role="alert"
            >
              <span className="block sm:inline">{error}</span>
            </div>
          )}

          <div className="text-sm text-center mt-2">
            <span className="text-gray-600">Doesn't have an account yet? </span>
            <button
              type="button"
              onClick={() => navigate("/register")}
              className="font-medium text-red-600 hover:text-red-500"
            >
              Register Here
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default LoginPage;
