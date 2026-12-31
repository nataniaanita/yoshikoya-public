import { useEffect, useState } from "react";
import { core } from "@tauri-apps/api";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";

type Voucher = {
  voucherId: number;
  name: string;
  discount: number;
  expiry_date: string;
  status: string;
};

function VoucherPage() {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [name, setName] = useState("");
  const [discount, setDiscount] = useState(0);
  const [expiryDate, setExpiryDate] = useState("");
  const [showVouchers, setShowVouchers] = useState(false);
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{
    user_id: number;
    role: string;
  } | null>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("loggedUser");
    if (storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    } else {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    fetchVouchers();
  }, []);

  const fetchVouchers = async () => {
    try {
      const res = await core.invoke<{ status: string; data: Voucher[] }>(
        "get_active_vouchers",
        { userId: currentUser?.user_id }
      );
      if (res.data) setVouchers(res.data);
      console.log("Fetched vouchers:", res.data);
    } catch (err) {
      console.error("Failed to fetch vouchers:", err);
    }
  };

  const handleCreateVoucher = async () => {
    if (!name || !discount || !expiryDate) {
      alert("Please fill all fields.");
      return;
    }
    try {
      await core.invoke("create_voucher", {
        name,
        discount: parseFloat(discount.toString()),
        expiryDate: expiryDate,
      });
      console.log("Voucher created successfully!");
      setName("");
      setDiscount(0);
      setExpiryDate("");
      fetchVouchers();
    } catch (err) {
      console.error("Failed to create voucher:", err);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date);
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-gray-50 p-6">
      <h1 className="text-3xl font-bold mb-6 text-red-600">Manage Vouchers</h1>

      <div className="w-full max-w-xl mb-10">
        <h2 className="text-xl font-semibold mb-4">Create New Voucher</h2>

        <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200">
          <div className="grid gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Voucher Name
              </label>
              <input
                type="text"
                placeholder="e.g. SUMMER10"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Discount (%)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                placeholder="e.g. 10"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              />
            </div>

            <div className="text-right mt-2">
              <button
                onClick={handleCreateVoucher}
                className="bg-red-600 global-hover text-white font-semibold px-4 py-2 rounded-md"
              >
                Create Voucher
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full max-w-3xl">
        {/* <h2 className="text-xl font-semibold mb-4">Active Vouchers</h2> */}

        {vouchers.length === 0 ? (
          <p className="text-gray-600">No active vouchers available.</p>
        ) : (
          <>
            <div className="flex justify-center mb-4">
              <button
                onClick={() => setShowVouchers((prev) => !prev)}
                className="bg-gray-200 hover:bg-gray-300 text-sm text-gray-800 px-4 py-2 rounded shadow-sm font-medium transition"
              >
                {showVouchers ? "Hide Voucher List" : "View All Vouchers"}
              </button>
            </div>

            <AnimatePresence>
              {showVouchers && (
                <motion.ul
                  className="grid md:grid-cols-2 gap-4"
                  initial={{ opacity: 0, y: -30 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -30 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                >
                  {vouchers.map((voucher) => (
                    <motion.li
                      key={voucher.voucherId}
                      className="bg-white border border-gray-200 p-4 rounded-lg shadow hover:shadow-md transition"
                      initial={{ opacity: 0, y: -20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      transition={{ duration: 0.4 }}
                    >
                      <div className="flex justify-between items-center">
                        <div>
                          <h3 className="text-lg font-semibold text-red-600">
                            {voucher.name}
                          </h3>
                          <p className="text-sm text-gray-500">
                            {`${voucher.discount}% off — expires on ${formatDate(
                              voucher.expiry_date
                            )}`}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold uppercase ${
                            voucher.status === "active"
                              ? "text-green-600"
                              : "text-gray-500"
                          }`}
                        >
                          {voucher.status}
                        </span>
                      </div>
                    </motion.li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </div>
  );
}

export default VoucherPage;
