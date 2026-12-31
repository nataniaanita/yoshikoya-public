import { useEffect, useState } from "react";
import { core } from "@tauri-apps/api";

type SellerIngredient = {
  ingredient_id: number;
  name: string;
  price_per_unit: number;
};

function IngredientSupplyPage() {
  const [ingredients, setIngredients] = useState<SellerIngredient[]>([]);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [branchId, setBranchId] = useState<number | null>(null);

  useEffect(() => {
    fetchIngredients();

    const stored = localStorage.getItem("loggedUser");
    if (stored) {
      const user = JSON.parse(stored);
      setBranchId(user.branchId);
    }
  }, []);

  const fetchIngredients = async () => {
    const res = await core.invoke<{ status: string; data: SellerIngredient[] }>(
      "get_seller_ingredients"
    );
    setIngredients(res.data);
  };

  const handleSupply = async (ingredient_id: number) => {
    const quantity = quantities[ingredient_id] || 0;
    if (quantity <= 0 || branchId === null) return;

    try {
      await core.invoke("supply_ingredient_to_branch", {
        ingredientId: ingredient_id,
        quantity,
        branchId,
      });
      alert("Restock successful, menu will be available tomorrow!");
      setQuantities({ ...quantities, [ingredient_id]: 0 });
    } catch (err) {
      console.error("Failed to supply:", err);
    }
  };

  return (
    <div className="p-13 bg-gray-50 min-h-screen">
      <h1 className="text-3xl font-bold mb-4 text-red-600">
        Supply Ingredients to Branch
      </h1>
      <div className="space-y-4">
        {ingredients.map((item) => (
          <div
            key={item.ingredient_id}
            className="flex items-center justify-between border p-4 rounded shadow-sm my-4"
          >
            <div>
              <p className="font-semibold">{item.name}</p>
              <p className="text-sm text-gray-600">
                Rp{item.price_per_unit}/pcs
              </p>
            </div>
            <div className="flex items-center gap-5">
              <input
                type="number"
                value={quantities[item.ingredient_id] || ""}
                placeholder="Qty"
                className="border p-2 rounded w-24"
                onChange={(e) =>
                  setQuantities({
                    ...quantities,
                    [item.ingredient_id]: parseInt(e.target.value) || 0,
                  })
                }
              />
              <button
                className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
                onClick={() => handleSupply(item.ingredient_id)}
              >
                Supply to Branch
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default IngredientSupplyPage;
