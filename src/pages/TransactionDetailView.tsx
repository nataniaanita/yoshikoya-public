import { core } from "@tauri-apps/api";
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";

type TransactionItemResponse = {
  item_id: number;
  menu_id: number;
  name: string;
  price: number;
  quantity: number;
  status: string;
};

type TransactionData = {
  transaction_id: number;
  total_price: number;
  discount_amount: number;
  final_price: number;
  items: TransactionItemResponse[];
  transaction_type: string;
  transaction_date: string;
  status: string;
};

type TransactionResponse = {
  status: string;
  message: string;
  data?: TransactionData;
};

function TransactionDetailView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [transaction, setTransaction] = useState<TransactionData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{
    user_id: number;
    role: string;
  } | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<number | null>(null);
  const [finalizing, setFinalizing] = useState<boolean>(false);

  useEffect(() => {
    const storedUser = localStorage.getItem("loggedUser");
    if (storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    } else {
      navigate("/login");
      return;
    }

    fetchTransaction();
  }, [id, navigate]);

  const fetchTransaction = async () => {
    if (!id) return;

    try {
      setLoading(true);
      const response = await core.invoke<TransactionResponse>(
        "get_transaction_by_id",
        {
          transactionId: parseInt(id, 10),
        }
      );

      if (response.status === "success" && response.data) {
        setTransaction(response.data);
      } else {
        setError(response.message || "Failed to fetch transaction");
      }
    } catch (err: any) {
      console.error("Error fetching transaction:", err);
      setError(err.toString());
    } finally {
      setLoading(false);
    }
  };

  const updateItemStatus = async (itemId: number, newStatus: string) => {
    if (!currentUser) {
      setError("You need to be logged in to update status");
      return;
    }

    try {
      setUpdatingItemId(itemId);
      const response = await core.invoke<TransactionResponse>(
        "update_transaction_item_status",
        {
          itemId: itemId,
          newStatus: newStatus,
          userId: currentUser.user_id,
        }
      );

      if (response.status === "success" && response.data) {
        setTransaction(response.data);
        alert(`Item status updated to ${newStatus}`);
      } else {
        setError(response.message || "Failed to update item status");
      }
    } catch (err: any) {
      console.error("Error updating status:", err);
      setError(err.toString());
    } finally {
      setUpdatingItemId(null);
    }
  };

  const finalizeTransaction = async () => {
    if (!currentUser || !transaction) return;

    try {
      setFinalizing(true);
      const response = await core.invoke<TransactionResponse>(
        "finalize_transaction",
        {
          transactionId: transaction.transaction_id,
          userId: currentUser.user_id,
        }
      );

      if (response.status === "success" && response.data) {
        setTransaction(response.data);
        alert("Transaction finalized successfully");
      } else {
        setError(response.message || "Failed to finalize transaction");
      }
    } catch (err: any) {
      console.error("Error finalizing transaction:", err);
      setError(err.toString());
    } finally {
      setFinalizing(false);
    }
  };

  const cancelTransaction = async () => {
    if (!currentUser || !transaction) return;

    if (transaction.items.some((item) => item.status !== "ordered")) {
      setError("Cannot cancel: some items are already being processed");
      return;
    }

    try {
      const response = await core.invoke<TransactionResponse>(
        "cancel_transaction",
        {
          transactionId: transaction.transaction_id,
          userId: currentUser.user_id,
        }
      );

      if (response.status === "success") {
        alert("Transaction cancelled successfully");
        navigate("/transactions");
      } else {
        setError(response.message || "Failed to cancel transaction");
      }
    } catch (err: any) {
      console.error("Error cancelling transaction:", err);
      setError(err.toString());
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rp${amount.toLocaleString("id-ID")}`;
  };

  const getNextStatus = (
    currentStatus: string,
    transactionType: string
  ): { status: string; label: string } | null => {
    if (!currentUser) return null;

    if (currentUser.role === "chef") {
      if (currentStatus === "ordered") {
        return { status: "cooking", label: "Start Cooking" };
      } else if (currentStatus === "cooking") {
        return { status: "cooked", label: "Mark as Cooked" };
      }
    }

    if (currentUser.role === "waiter") {
      if (currentStatus === "ordered") {
        return { status: "revise", label: "Revise Order" };
      } else if (currentStatus === "cooked" && transactionType === "dine_in") {
        return { status: "served", label: "Mark as Served" };
      }
    }

    if (
      currentUser.role === "delivery" &&
      currentStatus === "cooked" &&
      transactionType === "delivery"
    ) {
      return { status: "delivered", label: "Mark as Delivered" };
    }

    return null;
  };

  const canFinalize = (): boolean => {
    if (!transaction || !currentUser) return false;

    if (transaction.status !== "pending") return false;

    if (
      currentUser.role === "cashier" &&
      transaction.transaction_type === "dine_in"
    ) {
      return transaction.items.every((item) => item.status === "served");
    }

    if (
      currentUser.role === "delivery" &&
      transaction.transaction_type === "delivery"
    ) {
      return transaction.items.every((item) => item.status === "delivered");
    }

    return false;
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-3xl mx-auto">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <p>{error}</p>
          </div>
          <button
            onClick={() => navigate(-1)}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-md"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  if (!transaction) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-3xl mx-auto">
          <p className="text-gray-600">Transaction not found</p>
          <button
            onClick={() => navigate(-1)}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-md mt-4"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-red-600">
            Transaction #{transaction.transaction_id}
          </h1>
          <button
            onClick={() => navigate(-1)}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-md"
          >
            Back
          </button>
        </div>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <p>{error}</p>
          </div>
        )}

        <div className="bg-white p-6 rounded-lg shadow-md mb-6">
          <h2 className="text-xl font-semibold mb-4 border-b pb-2">
            Order Summary
          </h2>

          <div className="overflow-x-auto">
            <table className="min-w-full bg-white">
              <thead>
                <tr className="bg-gray-100 text-gray-600 uppercase text-sm leading-normal">
                  <th className="py-3 px-6 text-left">Item</th>
                  <th className="py-3 px-6 text-center">Quantity</th>
                  <th className="py-3 px-6 text-right">Price</th>
                  <th className="py-3 px-6 text-center">Status</th>
                  <th className="py-3 px-6 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="text-gray-600 text-sm">
                {transaction.items.map((item) => {
                  const nextStatusAction = getNextStatus(
                    item.status,
                    transaction.transaction_type
                  );

                  return (
                    <tr
                      key={item.item_id}
                      className="border-b border-gray-200 hover:bg-gray-50"
                    >
                      <td className="py-3 px-6 text-left">{item.name}</td>
                      <td className="py-3 px-6 text-center">{item.quantity}</td>
                      <td className="py-3 px-6 text-right">
                        {formatCurrency(item.price * item.quantity)}
                      </td>
                      <td className="py-3 px-6 text-center">
                        <span
                          className={`px-3 py-1 rounded-full text-xs ${
                            item.status === "ordered"
                              ? "bg-yellow-100 text-yellow-800"
                              : item.status === "cooking"
                                ? "bg-orange-100 text-orange-800"
                                : item.status === "cooked"
                                  ? "bg-blue-100 text-blue-800"
                                  : item.status === "served" ||
                                      item.status === "delivered"
                                    ? "bg-green-100 text-green-800"
                                    : ""
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-center">
                        {nextStatusAction ? (
                          <button
                            onClick={() =>
                              updateItemStatus(
                                item.item_id,
                                nextStatusAction.status
                              )
                            }
                            disabled={updatingItemId === item.item_id}
                            className={`text-xs px-3 py-1 rounded ${
                              updatingItemId === item.item_id
                                ? "bg-gray-300 cursor-not-allowed"
                                : currentUser?.role === "chef"
                                  ? "bg-orange-500 hover:bg-orange-600 text-white"
                                  : currentUser?.role === "waiter"
                                    ? "bg-blue-500 hover:bg-blue-600 text-white"
                                    : "bg-green-500 hover:bg-green-600 text-white"
                            }`}
                          >
                            {updatingItemId === item.item_id
                              ? "Updating..."
                              : nextStatusAction.label}
                          </button>
                        ) : (
                          <span className="text-xs text-gray-500">
                            No action available
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 space-y-2">
            <div className="flex justify-between text-gray-700">
              <span>Subtotal</span>
              <span>{formatCurrency(transaction.total_price)}</span>
            </div>

            {transaction.discount_amount > 0 && (
              <div className="flex justify-between text-green-600">
                <span>Discount</span>
                <span>-{formatCurrency(transaction.discount_amount)}</span>
              </div>
            )}

            <div className="flex justify-between font-bold text-lg pt-2 border-t">
              <span>Total</span>
              <span>{formatCurrency(transaction.final_price)}</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-4">
          {(currentUser?.role === "cashier" ||
            currentUser?.role === "customer") &&
            transaction.status === "pending" && (
              <button
                onClick={cancelTransaction}
                className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-md"
                disabled={transaction.items.some(
                  (item) => item.status !== "ordered"
                )}
              >
                Cancel Transaction
              </button>
            )}

          {(currentUser?.role === "cashier" ||
            currentUser?.role === "delivery") &&
            canFinalize() && (
              <button
                onClick={finalizeTransaction}
                className={`bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-md ${
                  finalizing ? "opacity-50 cursor-not-allowed" : ""
                }`}
                disabled={finalizing}
              >
                {finalizing ? "Finalizing..." : "Finalize Transaction"}
              </button>
            )}
        </div>
      </div>
    </div>
  );
}

export default TransactionDetailView;
