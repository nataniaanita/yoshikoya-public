import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";

type TransactionItem = {
  menu_id: number;
  name: string;
  price: number;
  quantity: number;
};

type Voucher = {
  voucher_id: number;
  name: string;
  discount: number;
  expiry_date: string;
  status: string;
};

type TransactionData = {
  transaction_id: number;
  total_price: number;
  discount_amount: number;
  final_price: number;
  items: TransactionItemResponse[];
  transaction_date: string;
  transaction_type: string;
  status: string;
};

type TransactionItemResponse = {
  item_id: number;
  menu_id: number;
  name: string;
  price: number;
  quantity: number;
  status: string;
};

type TransactionResponse = {
  status: string;
  message: string;
  data?: TransactionData;
};

function TransactionPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [cart, setCart] = useState<TransactionItem[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [selectedVoucher, setSelectedVoucher] = useState<Voucher | null>(null);
  const [userId, setUserId] = useState<number | null>(null);
  const [userRole, setUserRole] = useState<string>("");
  const [transactionType, setTransactionType] = useState<string>("dine_in");
  const [showDropdown, setShowDropdown] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactionComplete, setTransactionComplete] = useState(false);
  const [transactionData, setTransactionData] =
    useState<TransactionData | null>(null);
  const [branchId, setBranchId] = useState<number | null>(1);
  const [loadingVouchers, setLoadingVouchers] = useState(false);

  useEffect(() => {
    const storedUser = localStorage.getItem("loggedUser");
    if (storedUser) {
      const user = JSON.parse(storedUser);
      setUserId(user.user_id);
      setUserRole(user.role);
    } else {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    if (!userId || !userRole) return;

    if (userRole !== "customer" && userRole !== "cashier") {
      setError("Only customers or cashiers can create transactions");
      return;
    }

    const state = location.state as { items: TransactionItem[] };
    if (state?.items && state.items.length > 0) {
      setCart(state.items);
    } else {
      navigate("/cart");
      return;
    }

    fetchVouchers();
  }, [userId, userRole, location.state, navigate]);

  const fetchVouchers = async () => {
    if (!userId) {
      console.log("No userId, skipping voucher fetch");
      return;
    }
    setLoadingVouchers(true);
    setError(null);
    try {
      console.log("Trying to fetch vouchers for user_id:", userId);
      const response = await invoke<{ status: string; data: Voucher[] }>(
        "get_active_vouchers",
        { userId }
      );
      console.log("Voucher fetch response:", response);
      setVouchers(response.data || []);
    } catch (err) {
      console.error("Failed to fetch vouchers:", err);
      setError("Failed to load available vouchers. Please try again.");
    } finally {
      setLoadingVouchers(false);
    }
  };

  const totalPrice = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const discountAmount = selectedVoucher
    ? totalPrice * (selectedVoucher.discount / 100)
    : 0;
  const finalPrice = totalPrice - discountAmount;

  const formatCurrency = (amount: number) => {
    return `Rp${amount.toLocaleString("id-ID")}`;
  };

  const clearCart = async () => {
    if (!userId) return;

    for (const item of cart) {
      console.log("item menu id: ", item.menu_id);
      await invoke("remove_item_from_cart", {
        userId,
        menuId: item.menu_id,
      });
    }

    setCart([]);
  };

  const handleSubmit = async () => {
    if (!userId) {
      setError("User information not available. Please log in again.");
      return;
    }

    if (isProcessing) return;

    setIsProcessing(true);
    setError(null);

    try {
      const transactionRequest = {
        items: cart.map((item) => ({
          menu_id: item.menu_id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
        })),
        voucher_id: selectedVoucher?.voucher_id || null,
        transaction_type: transactionType,
        user_id: userId,
        branchId: branchId,
      };

      const response = await invoke<TransactionResponse>(
        "process_transaction",
        { transactionReq: transactionRequest }
      );

      if (response.status === "success" && response.data) {
        if (selectedVoucher) {
          await invoke("use_voucher", {
            userId,
            voucherId: selectedVoucher.voucher_id,
          });
          console.log("Voucher berhasil digunakan");
        }

        setTransactionComplete(true);
        setTransactionData(response.data);

        await clearCart();

        alert(
          `Pesanan berhasil dibuat! Total: ${formatCurrency(response.data.final_price)}`
        );

        navigate(`/transaction-detail/${response.data.transaction_id}`);
      } else {
        setError(response.message || "Gagal memproses transaksi");
      }
    } catch (err: any) {
      console.error("Transaction failed:", err);
      setError(err.toString() || "Failed to process transaction");
    } finally {
      setIsProcessing(false);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString || typeof dateString !== "string") {
      console.warn(`Invalid date string received: "${dateString}"`);
      return "Invalid Date";
    }

    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      console.warn(`Failed to parse date: "${dateString}"`);
      return "Invalid Date";
    }

    return new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold text-red-600 mb-6">Checkout</h1>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <p>{error}</p>
          </div>
        )}

        <div className="bg-white p-6 rounded-lg shadow-md mb-6">
          <h2 className="text-xl font-semibold mb-4 border-b pb-2">
            Order Summary
          </h2>

          {cart.length > 0 ? (
            <ul className="my-4 mb-6">
              {cart.map((item) => (
                <li
                  key={item.menu_id}
                  className="flex justify-between items-center border-b py-2"
                >
                  <div>
                    <span className="font-medium">{item.name}</span>
                    <span className="text-gray-500 ml-2">
                      x {item.quantity}
                    </span>
                  </div>
                  <span>{formatCurrency(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-500">No items in your order.</p>
          )}

          <div className="mt-4 space-y-2">
            <div className="flex justify-between text-gray-700">
              <span>Subtotal</span>
              <span>{formatCurrency(totalPrice)}</span>
            </div>

            {selectedVoucher && (
              <div className="flex justify-between text-green-600">
                <span>Discount ({selectedVoucher.name})</span>
                <span>-{formatCurrency(discountAmount)}</span>
              </div>
            )}

            <div className="flex justify-between font-bold text-lg pt-2 border-t">
              <span>Total</span>
              <span>{formatCurrency(finalPrice)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md mb-6">
          <h2 className="text-xl font-semibold mb-4">Apply Voucher</h2>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDropdown((prev) => !prev)}
              className="w-full px-4 py-3 border rounded bg-white shadow-sm text-left hover:border-gray-400 flex justify-between items-center"
            >
              <span>
                {selectedVoucher
                  ? `${selectedVoucher.name} - ${selectedVoucher.discount}% off`
                  : "Choose a voucher"}
              </span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 text-gray-400"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            {showDropdown && (
              <ul className="absolute z-10 w-full mt-2 bg-white border rounded shadow-lg max-h-60 overflow-y-auto">
                {vouchers.length > 0 ? (
                  vouchers.map((voucher) => (
                    <li
                      key={voucher.voucher_id}
                      onClick={() => {
                        setSelectedVoucher(voucher);
                        setShowDropdown(false);
                      }}
                      className={`px-4 py-3 cursor-pointer hover:bg-gray-50 ${
                        selectedVoucher?.voucher_id === voucher.voucher_id
                          ? "bg-blue-50 font-semibold"
                          : ""
                      }`}
                    >
                      <div className="font-medium">{voucher.name}</div>
                      <div className="text-sm text-gray-600 flex justify-between">
                        <span>{voucher.discount}% off</span>
                        <span>
                          Valid until: {formatDate(voucher.expiry_date)}
                        </span>
                      </div>
                    </li>
                  ))
                ) : (
                  <li className="px-4 py-3 text-gray-500">
                    No vouchers available
                  </li>
                )}
              </ul>
            )}
          </div>

          {selectedVoucher && (
            <button
              onClick={() => setSelectedVoucher(null)}
              className="mt-3 text-sm text-red-500 hover:underline flex items-center"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 mr-1"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
              Remove Voucher
            </button>
          )}
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md mb-6">
          <h2 className="text-xl font-semibold mb-4">Order Type</h2>
          <div className="flex gap-4">
            <label className="flex items-center">
              <input
                type="radio"
                name="orderType"
                value="dine_in"
                checked={transactionType === "dine_in"}
                onChange={() => setTransactionType("dine_in")}
                className="mr-2"
              />
              Dine In
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="orderType"
                value="delivery"
                checked={transactionType === "delivery"}
                onChange={() => setTransactionType("delivery")}
                className="mr-2"
              />
              Delivery
            </label>
          </div>
        </div>

        <div className="flex justify-between">
          <button
            onClick={() => navigate("/cart")}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-3 px-6 rounded-md"
            disabled={isProcessing}
          >
            Back to Cart
          </button>

          <button
            onClick={handleSubmit}
            disabled={isProcessing || cart.length === 0}
            className={`${
              isProcessing || cart.length === 0
                ? "bg-green-400 cursor-not-allowed"
                : "bg-green-600 hover:bg-green-700"
            } text-white font-medium py-3 px-6 rounded-md`}
          >
            {isProcessing ? "Processing..." : "Finalize Order"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default TransactionPage;
