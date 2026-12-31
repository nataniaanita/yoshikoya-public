import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import yoshinoyaLogo from "../assets/yoshinoyaLogo.png";
import { core } from "@tauri-apps/api";
import {
  Bell,
  ChevronDown,
  Home,
  Menu as MenuIcon,
  ShoppingCart,
  Building,
  Briefcase,
  User,
  LogOut,
  Receipt,
  Users,
} from "lucide-react";

type Notification = {
  notification_id: number;
  message: string;
  is_read: boolean | null;
};

type MenuItem = {
  label: string;
  to?: string;
  icon: React.ReactNode;
  submenu?: {
    label: string;
    to: string;
  }[];
};

function Navbar() {
  const [user, setUser] = useState<{
    userId: number;
    displayName: string;
    role: string;
    credential: string;
  } | null>(null);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [activeSubmenu, setActiveSubmenu] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const stored = localStorage.getItem("loggedUser");
    if (stored) {
      const parsed = JSON.parse(stored);
      setUser(parsed);
      fetchNotifications(parsed.user_id);
    }
  }, []);

  const fetchNotifications = async (userId: number) => {
    try {
      const res = await core.invoke<{
        status: string;
        data: Notification[];
      }>("get_notifications", { userId });

      const data = res.data || [];
      setNotifications(data.slice(0, 5));
      setUnreadCount(data.filter((n) => !n.is_read).length);
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("loggedUser");
    setUser(null);
    navigate("/login");
  };

  useEffect(() => {
    const handleClickOutside = () => {
      setActiveSubmenu(null);
      setShowNotifications(false);
    };

    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const getNavigationItems = (): MenuItem[] => {
    const items: MenuItem[] = [
      {
        label: "Home",
        to: "/",
        icon: <Home size={18} />,
      },
    ];

    if (user) {
      items.push({
        label: "Menu",
        to: "/menu",
        icon: <MenuIcon size={18} />,
      });

      items.push({
        label: "Transactions",
        to: "/transaction-list",
        icon: <Receipt size={18} />,
      });

      if (user.role === "customer" || user.role === "ceo") {
        items.push({
          label: "Cart",
          to: "/cart",
          icon: <ShoppingCart size={18} />,
        });
      }

      if (
        user.role === "ceo" ||
        user.role === "corporate hr officer" ||
        user.role === "branch hr officer"
      ) {
        items.push({
          label: "Employees",
          to: "/employee-list",
          icon: <Users size={18} />,
        });
      }

      const jobItems = [];

      if (
        user.role === "ceo" ||
        user.role === "corporate hr officer" ||
        user.role === "branch hr officer"
      ) {
        jobItems.push({ label: "Job Management", to: "/job-manage" });
      }

      if (
        user.role === "ceo" ||
        user.role === "corporate hr officer" ||
        user.role === "branch hr officer" ||
        user.role === "customer"
      ) {
        jobItems.push({ label: "Job Vacancy", to: "/job-list" });
      }

      if (user.role === "ceo" || user.role === "customer") {
        jobItems.push({ label: "My Applications", to: "/my-application" });
      }

      if (jobItems.length > 0) {
        items.push({
          label: "Jobs",
          icon: <Briefcase size={18} />,
          submenu: jobItems,
        });
      }

      const operationsItems = [];

      if (user.role === "branch marketing staff" || user.role === "ceo") {
        operationsItems.push({ label: "Voucher", to: "/voucher" });
      }

      if (user.role === "supplier" || user.role === "ceo") {
        operationsItems.push({
          label: "Ingredient Supply",
          to: "/ingredient-supply",
        });
      }

      if (user.role === "ceo" || user.role === "general manager") {
        operationsItems.push({ label: "Branch", to: "/branches" });
      }

      if (operationsItems.length > 0) {
        items.push({
          label: "Operations",
          icon: <Building size={18} />,
          submenu: operationsItems,
        });
      }
    }

    return items;
  };

  const navItems = getNavigationItems();

  const toggleSubmenu = (e: React.MouseEvent, label: string) => {
    e.stopPropagation();
    setActiveSubmenu(activeSubmenu === label ? null : label);
  };

  const toggleNotifications = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowNotifications(!showNotifications);
  };

  return (
    <nav className="bg-white text-black px-4 py-3 flex justify-between items-center shadow-sm relative">
      <div className="flex items-center">
        <img src={yoshinoyaLogo} alt="Logo" className="w-14 h-14 mr-4" />

        <button
          className="lg:hidden p-2 rounded-md hover:bg-gray-100"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          <MenuIcon size={24} />
        </button>
      </div>
      <div className="hidden lg:flex items-center space-x-1 flex-grow justify-center">
        {navItems.map((item) => (
          <div key={item.label} className="relative inline-block">
            {item.submenu ? (
              <div>
                <button
                  onClick={(e) => toggleSubmenu(e, item.label)}
                  className="flex items-center px-4 py-2 text-gray-800 hover:bg-gray-100 rounded-md transition-colors"
                >
                  <span className="mr-1">{item.icon}</span>
                  <span>{item.label}</span>
                  <ChevronDown size={16} className="ml-1" />
                </button>
                {activeSubmenu === item.label && (
                  <div className="absolute left-0 mt-1 w-48 bg-white rounded-md shadow-lg py-1 z-10">
                    {item.submenu.map((subItem) => (
                      <Link
                        key={subItem.label}
                        to={subItem.to}
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        onClick={() => setActiveSubmenu(null)}
                      >
                        {subItem.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <Link
                to={item.to || "#"}
                className="flex items-center px-4 py-2 text-gray-800 hover:bg-gray-100 rounded-md transition-colors"
              >
                <span className="mr-1">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            )}
          </div>
        ))}
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden absolute top-full left-0 right-0 bg-white shadow-md z-50">
          {navItems.map((item) => (
            <div key={item.label} className="border-b border-gray-200">
              {item.submenu ? (
                <div>
                  <button
                    onClick={(e) => toggleSubmenu(e, item.label)}
                    className="flex items-center w-full px-4 py-3 text-left"
                  >
                    <span className="mr-2">{item.icon}</span>
                    <span>{item.label}</span>
                    <ChevronDown size={16} className="ml-auto" />
                  </button>
                  {activeSubmenu === item.label && (
                    <div className="bg-gray-50 px-4 py-2">
                      {item.submenu.map((subItem) => (
                        <Link
                          key={subItem.label}
                          to={subItem.to}
                          className="block py-2 pl-8 text-sm hover:text-blue-600"
                          onClick={() => {
                            setActiveSubmenu(null);
                            setMobileMenuOpen(false);
                          }}
                        >
                          {subItem.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to={item.to || "#"}
                  className="flex items-center w-full px-4 py-3"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span className="mr-2">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center space-x-4">
        {user && (
          <div className="relative">
            <button
              className="relative p-1 rounded-full hover:bg-gray-100"
              onClick={(e) => toggleNotifications(e)}
            >
              <Bell className="w-5 h-5 text-gray-800 relative top-[1px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 text-xs bg-red-600 text-white rounded-full w-4 h-4 flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-64 bg-white shadow-lg rounded-md p-3 z-50 border">
                <p className="font-semibold mb-2">Recent Notifications</p>
                {notifications.length === 0 ? (
                  <p className="text-sm text-gray-500">No notifications</p>
                ) : (
                  <ul className="text-sm max-h-60 overflow-y-auto space-y-1">
                    {notifications.map((notif) => (
                      <li
                        key={notif.notification_id}
                        className={`p-2 rounded ${
                          notif.is_read
                            ? "text-gray-500"
                            : "font-semibold text-black"
                        }`}
                      >
                        {notif.message}
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  onClick={() => {
                    setShowNotifications(false);
                    navigate("/notifications");
                  }}
                  className="text-blue-600 text-sm mt-2 hover:underline"
                >
                  View all notifications
                </button>
              </div>
            )}
          </div>
        )}

        {!user ? (
          <Link
            to="/login"
            className="px-4 py-2 text-blue-600 font-medium hover:underline"
          >
            Login
          </Link>
        ) : (
          <div className="flex items-center">
            <button
              onClick={() => navigate("/profile")}
              className="flex items-center text-blue-600 font-medium hover:underline"
            >
              <User size={22} className="mx-3 text-black" />
              <div className="text-left ">
                <div>{user.displayName}</div>
                {user.role !== "customer" && (
                  <div className="text-xs text-gray-500">{user.role}</div>
                )}
              </div>
            </button>

            <button
              onClick={handleLogout}
              className="ml-4 flex items-center bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded"
            >
              <LogOut size={16} className="mr-1" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
