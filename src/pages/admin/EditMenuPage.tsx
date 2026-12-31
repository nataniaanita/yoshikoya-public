import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { core } from "@tauri-apps/api";

type Ingredient = {
  ingredient_id: number;
  name: string;
};

type SelectedIngredient = {
  ingredient_id: number;
  qty_needed: number;
};

function EditMenuPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<{ userId: string; role: string } | null>(
    null
  );
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [price, setPrice] = useState(0);
  const [description, setDescription] = useState("");
  const [selectedIngredients, setSelectedIngredients] = useState<
    SelectedIngredient[]
  >([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const storedUser = localStorage.getItem("loggedUser");
    if (storedUser) setUser(JSON.parse(storedUser));
    fetchIngredients();
    fetchMenuDetail();
  }, []);

  const fetchIngredients = async () => {
    const res = await core.invoke<{ status: string; data: Ingredient[] }>(
      "get_ingredient_list"
    );
    setIngredients(res.data);
  };

  const fetchMenuDetail = async () => {
    if (!id) return;
    const res = await core.invoke<{ status: string; data: any }>(
      "get_menu_by_id",
      {
        menuId: parseInt(id),
      }
    );

    const menu = res.data;
    setName(menu.name);
    setType(menu.type || "");
    setDescription(menu.description || "");
    setPrice(menu.price);
    if (menu.image) {
      const base64 = `data:image/jpeg;base64,${menu.image}`;
      setImagePreview(base64);
    }

    // const ingRes = await core.invoke<{
    //   status: string;
    //   data: SelectedIngredient[];
    // }>("get_menu_ingredients", { menuId: parseInt(id) });
    // setSelectedIngredients(ingRes.data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    let imageBuffer: number[] | null = null;

    if (imageFile) {
      const arrayBuffer = await imageFile.arrayBuffer();
      imageBuffer = Array.from(new Uint8Array(arrayBuffer));
    }

    if (
      !name ||
      price <= 0 ||
      selectedIngredients.length === 0 ||
      selectedIngredients.some((i) => i.qty_needed <= 0)
    ) {
      setErrorMsg("Please fill in all required fields.");
      return;
    }

    setLoading(true);
    if (!id) {
      setErrorMsg("Menu ID is missing");
      return;
    }

    try {
      await core.invoke("update_menu", {
        menuId: parseInt(id),
        payload: {
          name,
          description: description || null,
          price,
          image: imageBuffer,
          type: type || null,
          ingredients: selectedIngredients,
        },
      });

      alert("Menu updated successfully");
      navigate("/menu");
    } catch (error) {
      console.error("failed to update menu: ", error);
      setErrorMsg("Something went wrong while updating the menu.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-gray-50 p-6">
      <h1 className="text-3xl font-bold mb-6 text-red-600">Edit Menu</h1>

      {errorMsg && (
        <div className="mb-4 text-red-600 font-semibold">{errorMsg}</div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 rounded-md shadow-md w-full max-w-lg space-y-4"
      >
        <div>
          <label className="block mb-1 font-semibold">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full p-2 border rounded"
          />
        </div>
        <br />
        <div>
          <label className="block mb-1 font-semibold text-gray-700">Type</label>
          <div className="relative">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              required
              className="w-full appearance-none p-2 border rounded-md bg-white text-gray-700 focus:ring-2 focus:ring-red-400 focus:outline-none"
            >
              <option value="">Select type</option>
              <option value="food">food</option>
              <option value="drink">drink</option>
              <option value="dessert">dessert</option>
            </select>
            <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
              <svg
                className="w-4 h-4 text-gray-400"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>
        <br />
        <div>
          <label className="block mb-1 font-semibold">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-2 border rounded"
          />
        </div>
        <br />
        <div>
          <label className="block mb-1 font-semibold">Price (Rp)</label>
          <input
            type="number"
            value={price}
            onChange={(e) => {
              const val = parseInt(e.target.value);
              if (!isNaN(val) && val > 0) setPrice(val);
            }}
            required
            className="w-full p-2 border rounded"
          />
        </div>
        <br />
        <div>
          <label className="block mb-1 font-semibold">Ingredients</label>
          <div className="space-y-2">
            {ingredients.map((ingredient) => {
              const selected = selectedIngredients.find(
                (s) => s.ingredient_id === ingredient.ingredient_id
              );
              return (
                <div
                  key={ingredient.ingredient_id}
                  className="flex items-center gap-2"
                >
                  <input
                    type="checkbox"
                    checked={!!selected}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIngredients((prev) => [
                          ...prev,
                          {
                            ingredient_id: ingredient.ingredient_id,
                            qty_needed: 1,
                          },
                        ]);
                      } else {
                        setSelectedIngredients((prev) =>
                          prev.filter(
                            (item) =>
                              item.ingredient_id !== ingredient.ingredient_id
                          )
                        );
                      }
                    }}
                  />
                  <span className="w-40">{ingredient.name}</span>
                  {selected && (
                    <input
                      type="number"
                      min={1}
                      value={selected.qty_needed}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (!isNaN(val) && val >= 1) {
                          setSelectedIngredients((prev) =>
                            prev.map((item) =>
                              item.ingredient_id === ingredient.ingredient_id
                                ? { ...item, qty_needed: val }
                                : item
                            )
                          );
                        }
                      }}
                      className="w-24 p-1 border rounded"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <br />
        <div>
          <label className="block mb-1 font-semibold text-gray-700">
            Upload Image
          </label>
          <label
            htmlFor="image-upload"
            className="w-full flex flex-col items-center justify-center p-4 border-2 border-dashed border-gray-300 rounded-md cursor-pointer hover:border-red-400 transition"
          >
            <span className="text-sm text-gray-500 mb-2">
              {imageFile
                ? "Image selected"
                : "Click to upload or drag image here"}
            </span>
            <input
              id="image-upload"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setImageFile(file);
                  const reader = new FileReader();
                  reader.onloadend = () => {
                    setImagePreview(reader.result as string);
                  };
                  reader.readAsDataURL(file);
                }
              }}
            />
            {imagePreview && (
              <img
                src={imagePreview}
                alt="Preview"
                className="mt-2 h-32 object-cover rounded shadow"
              />
            )}
          </label>
        </div>
        <br />
        <button
          type="submit"
          disabled={loading}
          className={`w-full py-2 rounded text-white ${loading ? "bg-gray-500" : "bg-blue-600 hover:bg-blue-700"}`}
        >
          {loading ? "Updating..." : "Update Menu"}
        </button>
      </form>
    </div>
  );
}

export default EditMenuPage;
