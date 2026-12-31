import { core } from "@tauri-apps/api";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { parseISO, format } from "date-fns";

type TransactionSummary = {
  transaction_id: number;
  total_price: number;
  discount_amount: number;
  final_price: number;
  transaction_date: string;
  transaction_type: string;
  status: string;
  items: TransactionItem[];
};

type TransactionItem = {
  item_id: number;
  menu_id: number;
  name: string;
  price: number;
  quantity: number;
  status: string;
};

function TransactionListPage() {
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<TransactionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{
    user_id: number;
    role: string;
    name?: string;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");

  useEffect(() => {
    const storedUser = localStorage.getItem("loggedUser");
    if (storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    } else {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    if (currentUser) {
      fetchTransactions();
    }
  }, [currentUser]);

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!currentUser) {
        setError("User not logged in");
        setLoading(false);
        navigate("/login");
        return;
      }

      const response = await core.invoke<TransactionSummary[]>(
        "get_user_transactions",
        {
          userId: currentUser.user_id,
          role: currentUser.role,
        }
      );

      setTransactions(response);
    } catch (err: any) {
      console.error("Error fetching transactions:", err);
      setError(err.toString());
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rp${amount.toLocaleString("id-ID")}`;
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

  const getStatusBadgeClass = (status: string) => {
    switch (status.toLowerCase()) {
      case "completed":
        return "bg-green-100 text-green-800";
      case "cancelled":
        return "bg-red-100 text-red-800";
      case "processing":
        return "bg-blue-100 text-blue-800";
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getTypeIcon = (type: string) => {
    if (type === "dine_in") {
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
          />
        </svg>
      );
    } else {
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 10V3L4 14h7v7l9-11h-7z"
          />
        </svg>
      );
    }
  };

  const filteredTransactions = transactions.filter((transaction) => {
    if (
      statusFilter !== "all" &&
      transaction.status.toLowerCase() !== statusFilter.toLowerCase()
    ) {
      return false;
    }

    if (typeFilter !== "all" && transaction.transaction_type !== typeFilter) {
      return false;
    }

    if (dateFilter) {
      const filterDate = new Date(dateFilter).setHours(0, 0, 0, 0);
      const transactionDate = new Date(transaction.transaction_date).setHours(
        0,
        0,
        0,
        0
      );
      if (filterDate !== transactionDate) {
        return false;
      }
    }

    if (
      searchTerm &&
      !transaction.transaction_id.toString().includes(searchTerm)
    ) {
      return false;
    }

    return true;
  });

  const resetFilters = () => {
    setStatusFilter("all");
    setTypeFilter("all");
    setDateFilter("");
    setSearchTerm("");
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-red-600">Transactions</h1>
          {currentUser?.role === "customer" && (
            <button
              onClick={() => navigate("/menu")}
              className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-md"
            >
              New Order
            </button>
          )}
        </div>
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <p>{error}</p>
          </div>
        )}
        <div className="bg-white p-6 rounded-lg shadow-md mb-6">
          <h2 className="text-lg font-semibold mb-4">Filters</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="appearance-none w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Type
              </label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="appearance-none w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                <option value="all">All Types</option>
                <option value="dine_in">Dine In</option>
                <option value="delivery">Delivery</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date
              </label>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Search by ID
              </label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Transaction ID"
                className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              onClick={resetFilters}
              className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-md mr-2"
            >
              Reset Filters
            </button>
            <button
              onClick={fetchTransactions}
              className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-md"
            >
              Refresh
            </button>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          {filteredTransactions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      ID
                    </th>
                    <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Type
                    </th>
                    <th className="py-3 px-6 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Total
                    </th>
                    <th className="py-3 px-6 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredTransactions.map((transaction) => (
                    <tr
                      key={transaction.transaction_id}
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() =>
                        navigate(
                          `/transaction-detail/${transaction.transaction_id}`
                        )
                      }
                    >
                      <td className="py-4 px-6 text-sm text-gray-900">
                        #{transaction.transaction_id}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-500">
                        {formatDate(transaction.transaction_date)}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-500">
                        <div className="flex items-center">
                          <span className="text-gray-500 mr-2">
                            {getTypeIcon(transaction.transaction_type)}
                          </span>
                          {transaction.transaction_type === "dine_in"
                            ? "Dine In"
                            : "Delivery"}
                        </div>
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-900 text-right font-medium">
                        {formatCurrency(transaction.final_price)}
                      </td>
                      <td className="py-4 px-6 text-sm text-center">
                        <span
                          className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadgeClass(transaction.status)}`}
                        >
                          {transaction.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 px-6 text-center">
              <p className="text-gray-500">
                No transactions found with the current filters.
              </p>
              {(statusFilter !== "all" ||
                typeFilter !== "all" ||
                dateFilter ||
                searchTerm) && (
                <button
                  onClick={resetFilters}
                  className="mt-4 text-red-600 hover:text-red-800 font-medium"
                >
                  Clear filters and try again
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default TransactionListPage;
