import { core } from "@tauri-apps/api";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

type CartItem = {
  menu_id: number;
  name: string;
  price: number;
  quantity: number;
};

function CartPage() {
  const navigate = useNavigate();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("loggedUser");
    let userId;

    if (stored) {
      const parsed = JSON.parse(stored);
      userId = parsed.user_id;
    }

    if (userId) {
      core
        .invoke<{ status: string; data: CartItem[] }>("view_cart_items", {
          userId,
        })
        .then((res) => setCart(res.data))
        .catch((err) => {
          console.error("Failed to fetch cart items", err);
        });
    }
  }, []);

  const formatCurrency = (amount: number) => {
    return `Rp${amount.toLocaleString("id-ID")}`;
  };

  const totalPrice = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const confirmClear = () => {
    setIsModalOpen(true);
  };

  const handleConfirmClear = async () => {
    await clearCart();
    setIsModalOpen(false);
  };

  const clearCart = async () => {
    const stored = localStorage.getItem("loggedUser");
    let userId;

    if (stored) {
      const parsed = JSON.parse(stored);
      userId = parsed.user_id;
    }

    for (const item of cart) {
      console.log("item menu id: ", item.menu_id);
      await core.invoke("remove_item_from_cart", {
        userId,
        menuId: item.menu_id,
      });
    }

    setCart([]);
  };

  const handleProceedToCheckout = () => {
    if (cart.length === 0) {
      alert("Your cart is empty!");
      return;
    }

    navigate("/transaction", {
      state: {
        items: cart,
      },
    });
  };

  const updateQuantity = async (menuId: number, newQty: number) => {
    console.log("Updating quantity for menu", menuId, "to", newQty);

    const stored = localStorage.getItem("loggedUser");
    let userId;

    if (stored) {
      const parsed = JSON.parse(stored);
      userId = parsed.user_id;
    }

    if (newQty <= 0) {
      await core.invoke("remove_item_from_cart", {
        userId,
        menuId,
      });
    } else {
      await core.invoke("add_item_to_cart", {
        userId,
        menuId,
        quantity: newQty,
      });
    }

    const res = await core.invoke<{ status: string; data: CartItem[] }>(
      "view_cart_items",
      { userId }
    );
    setCart(res.data);
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-gray-50 p-6">
      <h1 className="text-3xl font-bold mb-6 text-red-600">Your Cart</h1>

      {cart.length === 0 ? (
        <p className="text-gray-600">Your cart is empty.</p>
      ) : (
        <div className="w-full max-w-3xl">
          {cart.map((item) => (
            <div
              key={item.menu_id}
              className="flex justify-between items-center bg-white p-4 shadow-md rounded-md mb-4"
            >
              <div className="flex flex-col">
                <h2 className="text-lg font-semibold">{item.name}</h2>
                <div className="flex items-center gap-2 mt-2">
                  <span>Quantity: {item.quantity}</span>
                </div>
              </div>
              <div className="flex flex-col">
                <p className="text-gray-800 font-semibold">
                  {formatCurrency(item.price * item.quantity)}
                </p>
                <div className="flex justify-evenly">
                  <button
                    onClick={() =>
                      updateQuantity(item.menu_id, item.quantity + 1)
                    }
                    className="px-2 py-1 bg-gray-300 rounded hover:bg-gray-400 text-sm"
                  >
                    +
                  </button>
                  <button
                    onClick={() =>
                      updateQuantity(item.menu_id, item.quantity - 1)
                    }
                    className="px-2 py-1 bg-gray-300 rounded hover:bg-gray-400 text-sm"
                  >
                    -
                  </button>
                </div>
              </div>
            </div>
          ))}

          <div className="text-right mt-6">
            <h2 className="text-xl font-bold">
              Total: {formatCurrency(totalPrice)}
            </h2>
          </div>

          <div className="flex justify-end gap-4 mt-4">
            <button
              onClick={confirmClear}
              className="bg-red-600 text-white px-4 py-2 rounded global-hover text-sm"
            >
              Clear cart
            </button>

            <button
              onClick={handleProceedToCheckout}
              className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm"
            >
              Proceed to Checkout
            </button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Confirm Clear Cart</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to clear all items from your cart?
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-100 text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmClear}
                className="px-4 py-2 bg-red-600 text-white rounded-md global-hover"
              >
                Clear Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CartPage;
