import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useNavigate } from "react-router-dom";
import DeleteConfirmModal from "../components/DeleteConfirmModal";
import { ChevronLeft, ChevronRight } from "lucide-react";

type MenuItem = {
  menu_id: number;
  name: string;
  description: string | null;
  price: number;
  image_base64: string | null;
  type: string | null;
  is_available: boolean;
};

type Voucher = {
  voucher_id: number;
  name: string;
  discount: number;
  expiry_date: string;
  status: string;
};

function MenuPage() {
  const [user, setUser] = useState<{
    user_id: number;
    role: string;
    credential: string;
  } | null>(null);
  const navigate = useNavigate();
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [currentVoucherIndex, setCurrentVoucherIndex] = useState(0);
  const [isVoucherAnimating, setIsVoucherAnimating] = useState(false);
  const [hoveredMenu, setHoveredMenu] = useState<MenuItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menusPerPage = 3;

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [menuToDelete, setMenuToDelete] = useState<MenuItem | null>(null);

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [sortOrder, setSortOrder] = useState("asc");
  const [filteredMenus, setFilteredMenus] = useState<MenuItem[]>([]);

  const indexOfLastMenu = currentPage * menusPerPage;
  const indexOfFirstMenu = indexOfLastMenu - menusPerPage;
  const currentMenus = filteredMenus.slice(indexOfFirstMenu, indexOfLastMenu);
  const totalPages = Math.ceil(filteredMenus.length / menusPerPage);

  useEffect(() => {
    const stored = localStorage.getItem("loggedUser");
    if (stored) {
      const parsed = JSON.parse(stored);
      setUser(parsed);
    }
  }, []);

  useEffect(() => {
    fetchMenus();
    if (user?.user_id) {
      fetchVouchers();
    }
  }, [user?.user_id]);

  useEffect(() => {
    if (vouchers.length <= 1) return;

    const timer = setInterval(() => {
      nextVoucherSlide();
    }, 2500);

    return () => clearInterval(timer);
  }, [currentVoucherIndex, vouchers.length]);

  useEffect(() => {
    let updated = [...menus];

    if (filterType) {
      updated = updated.filter(
        (menu) => menu.type?.toLowerCase() === filterType.toLowerCase()
      );
      console.log("After type filter:", updated.length, "items");
    }

    if (search.trim() !== "") {
      updated = updated.filter((menu) =>
        menu.name.toLowerCase().includes(search.toLowerCase())
      );
      console.log("After search filter:", updated.length, "items");
    }

    if (sortBy) {
      updated.sort((a, b) => {
        let aValue = sortBy === "price" ? a.price : a.name.toLowerCase();
        let bValue = sortBy === "price" ? b.price : b.name.toLowerCase();

        if (sortBy === "price") {
          return sortOrder === "asc" ? a.price - b.price : b.price - a.price;
        } else {
          if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
          if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
          return 0;
        }
      });
      console.log("After sorting:", updated[0]?.name, updated[0]?.price);
    }

    setFilteredMenus(updated);
    setCurrentPage(1);
  }, [menus, search, filterType, sortBy, sortOrder]);

  const fetchMenus = async () => {
    try {
      const response = await invoke<{
        status: string;
        data: MenuItem[];
      }>("get_menu_list");
      console.log("Fetched menus:", response.data.length);
      setMenus(response.data);
      setFilteredMenus(response.data);
    } catch (error) {
      console.error("Failed to fetch menu: ", error);
      setError("Failed to load menus. Please try again.");
    }
  };

  const fetchVouchers = async () => {
    if (!user?.user_id) {
      console.log("No user_id, skipping voucher fetch");
      return;
    }
    setLoadingVouchers(true);
    setError(null);
    try {
      console.log("Fetching vouchers for user_id:", user.user_id);
      const response = await invoke<{ status: string; data: Voucher[] }>(
        "get_active_vouchers",
        { userId: user.user_id }
      );
      console.log("Voucher fetch response:", response);
      if (response.data) {
        setVouchers(response.data);
      } else {
        setVouchers([]);
      }
    } catch (error) {
      console.error("Failed to fetch vouchers: ", error);
      setError("Failed to load vouchers. Please try again.");
    } finally {
      setLoadingVouchers(false);
    }
  };

  const handleDeleteClick = (menu: MenuItem) => {
    setMenuToDelete(menu);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!menuToDelete) return;

    try {
      await invoke("delete_menu", {
        menuId: menuToDelete.menu_id,
      });
      setShowDeleteModal(false);
      console.log("Menu deleted successfully");
      fetchMenus();
    } catch (err) {
      console.error("Failed to delete menu:", err);
      setShowDeleteModal(false);
      setError("Failed to delete menu. Please try again.");
    }
  };

  const handleCancelDelete = () => {
    setShowDeleteModal(false);
    setMenuToDelete(null);
  };

  const addToCart = async (menu: MenuItem) => {
    console.log("Add to Cart clicked for:", menu.name);

    if (!user) {
      console.log("Please login first.");
      setError("Please log in to add items to cart.");
      return;
    }

    const user_id = user?.user_id;

    if (isNaN(user_id)) {
      console.log("Invalid user ID. Please login again.");
      setError("Invalid user ID. Please log in again.");
      return;
    }

    try {
      await invoke("add_item_to_cart", {
        userId: user_id,
        menuId: menu.menu_id,
        quantity: 1,
      });
      console.log("Item added to cart");
    } catch (err) {
      console.error("Failed to add to cart:", err);
      setError("Failed to add item to cart. Please try again.");
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rp${amount.toLocaleString("id-ID")}`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return "Invalid Date";
    }
    return new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date);
  };

  const handleCreateMenu = () => {
    navigate("/create-menu");
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
  };

  const handleFilterTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilterType(e.target.value);
  };

  const handleSortByChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSortBy(e.target.value);
  };

  const handleSortOrderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSortOrder(e.target.value);
  };

  const nextVoucherSlide = () => {
    if (isVoucherAnimating || vouchers.length <= 1) return;

    setIsVoucherAnimating(true);
    setCurrentVoucherIndex((prev) => (prev + 1) % vouchers.length);

    setTimeout(() => setIsVoucherAnimating(false), 500);
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-gray-50 p-6">
      <DeleteConfirmModal
        isOpen={showDeleteModal}
        name={menuToDelete?.name || ""}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />

      <h1 className="text-3xl font-bold mb-6 text-red-600">Our Menu</h1>

      {error && (
        <div className="w-full max-w-6xl bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {loadingVouchers ? (
        <div className="w-full max-w-6xl text-center py-4">
          <div className="inline-block animate-spin rounded-full h-6 w-6 border-4 border-gray-300 border-t-blue-600 mb-2"></div>
          <p className="text-gray-600">Loading vouchers...</p>
        </div>
      ) : vouchers.length > 0 ? (
        <div className="w-full max-w-6xl mb-4">
          <div className="relative bg-gradient-to-r bg-red-600 rounded-lg shadow-md overflow-hidden h-16 flex items-center">
            {vouchers.length > 1 && (
              <button
                onClick={() =>
                  setCurrentVoucherIndex((prev) =>
                    prev === 0 ? vouchers.length - 1 : prev - 1
                  )
                }
                className="absolute left-2 text-white opacity-70 hover:opacity-100 transition-opacity z-10"
                aria-label="Previous voucher"
              >
                <ChevronLeft size={20} />
              </button>
            )}

            {vouchers.length > 1 && (
              <button
                onClick={() =>
                  setCurrentVoucherIndex((prev) => (prev + 1) % vouchers.length)
                }
                className="absolute right-2 text-white opacity-70 hover:opacity-100 transition-opacity z-10"
                aria-label="Next voucher"
              >
                <ChevronRight size={20} />
              </button>
            )}

            <div className="relative w-full px-10 overflow-hidden">
              <div
                className="flex transition-transform duration-500 ease-in-out"
                style={{
                  transform: `translateX(-${currentVoucherIndex * 100}%)`,
                }}
              >
                {vouchers.map((voucher, index) => (
                  <div
                    key={voucher.voucher_id || index}
                    className="min-w-full flex flex-col items-center justify-center"
                  >
                    <div className="flex items-center gap-2">
                      <div className="bg-white text-red-600 font-bold px-2 py-1 rounded text-sm">
                        {voucher.discount}% OFF
                      </div>
                      <div className="text-white font-medium">
                        <span className="mr-1">{voucher.name}</span>
                        <span className="text-xs opacity-90">
                          · Valid until {formatDate(voucher.expiry_date)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {vouchers.length > 1 && (
              <div className="absolute bottom-1 left-0 right-0 flex justify-center gap-1">
                {vouchers.map((_, index) => (
                  <div
                    key={index}
                    className={`h-1 rounded-full transition-all ${
                      index === currentVoucherIndex
                        ? "w-3 bg-white"
                        : "w-1 bg-white/50"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full max-w-6xl text-center py-4">
          <p className="text-gray-600">No vouchers available.</p>
        </div>
      )}

      <div className="flex md:flex-row gap-4 mb-4 w-full max-w-6xl">
        <input
          type="text"
          placeholder="Search menu..."
          className="p-2 border rounded w-full"
          value={search}
          onChange={handleSearchChange}
        />
        <div className="flex gap-2">
          <select
            className="appearance-none px-4 py-2 border rounded-md bg-white-0 text-gray-700 focus:ring-2 focus:ring-red-400 focus:outline-none shadow-sm transition"
            value={filterType}
            onChange={handleFilterTypeChange}
          >
            <option value="">All Types</option>
            <option value="Food">Food</option>
            <option value="Drink">Drink</option>
            <option value="Dessert">Dessert</option>
          </select>
          <select
            className="appearance-none px-4 py-2 border rounded-md bg-white-0 text-gray-700 focus:ring-2 focus:ring-red-400 focus:outline-none shadow-sm transition"
            value={sortBy}
            onChange={handleSortByChange}
          >
            <option value="">Sort By</option>
            <option value="name">Name</option>
            <option value="price">Price</option>
          </select>
          <select
            className="appearance-none px-4 py-2 border rounded-md bg-white-0 text-gray-700 focus:ring-2 focus:ring-red-400 focus:outline-none shadow-sm transition"
            value={sortOrder}
            onChange={handleSortOrderChange}
          >
            <option value="asc">Asc</option>
            <option value="desc">Desc</option>
          </select>
        </div>
      </div>

      {(user?.role.toLowerCase() === "branch marketing staff" ||
        user?.role.toLowerCase() === "ceo") && (
        <button
          onClick={handleCreateMenu}
          className="mb-6 px-6 py-2 bg-blue-600 text-white rounded blue-hover"
        >
          Create New Menu
        </button>
      )}

      {filteredMenus.length === 0 ? (
        <div className="w-full max-w-6xl bg-white p-8 rounded-md shadow text-center">
          <p className="text-xl">No menu items found matching your criteria.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 w-full max-w-6xl">
            {currentMenus.map((menu) => (
              <div
                key={menu.menu_id}
                className="relative bg-white shadow-md rounded-md overflow-hidden hover:shadow-lg transition border-1"
                onMouseEnter={() => setHoveredMenu(menu)}
                onMouseLeave={() => setHoveredMenu(null)}
              >
                {menu.type && (
                  <div className="absolute top-2 right-2 bg-blue-500 text-white text-xs font-semibold px-2 py-1 rounded-full shadow-md z-10">
                    {menu.type}
                  </div>
                )}

                <div className="flex items-center p-4 h-40 gap-4">
                  <div className="relative h-full w-40">
                    {menu.image_base64 ? (
                      <img
                        src={`data:image/jpeg;base64,${menu.image_base64}`}
                        alt={menu.name}
                        className="h-full w-full object-cover rounded"
                      />
                    ) : (
                      <div className="h-full w-full bg-gray-200 rounded flex items-center justify-center">
                        <span className="text-gray-500">No Image</span>
                      </div>
                    )}

                    {!menu.is_available && (
                      <div className="absolute top-0 left-0 w-full h-full bg-[rgba(0,0,0,0.6)] rounded flex items-center justify-center z-10">
                        <span className="text-white font-bold text-lg">
                          Sold Out
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col justify-between h-full flex-1">
                    <div>
                      <h2 className="text-2xl font-semibold">{menu.name}</h2>
                      <p className="text-gray-600 text-xl">
                        {formatCurrency(menu.price)}
                      </p>
                    </div>
                    <p className="text-xs">Hover For More Info</p>
                  </div>
                </div>

                {hoveredMenu?.menu_id === menu.menu_id && (
                  <div className="absolute top-0 left-0 w-full h-full bg-white bg-opacity-90 p-4 rounded-md flex flex-col justify-center items-center text-center z-50 pointer-events-auto">
                    <p className="text-gray-600 mb-2">
                      {hoveredMenu.description || "No description"}
                    </p>
                    {user?.role.toLowerCase() === "branch marketing staff" ||
                    user?.role.toLowerCase() === "ceo" ? (
                      <div className="flex gap-4">
                        {user?.role.toLowerCase() === "ceo" &&
                          menu.is_available && (
                            <button
                              onClick={() => {
                                if (hoveredMenu) {
                                  addToCart(hoveredMenu);
                                }
                              }}
                              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                            >
                              Add to Cart
                            </button>
                          )}
                        <button
                          onClick={() =>
                            navigate(`/edit-menu/${hoveredMenu.menu_id}`)
                          }
                          className="px-4 py-1 bg-yellow-500 text-white rounded hover:bg-yellow-600"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteClick(hoveredMenu)}
                          className="px-4 py-1 bg-red-500 text-white rounded global-hover"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      user?.role.toLowerCase() === "customer" &&
                      menu.is_available && (
                        <button
                          onClick={() => {
                            if (hoveredMenu) {
                              addToCart(hoveredMenu);
                            }
                          }}
                          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                        >
                          Add to Cart
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-center mt-6 gap-4 items-center w-full">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className={`px-4 py-2 rounded ${
                currentPage === 1
                  ? "bg-gray-300 cursor-not-allowed"
                  : "bg-blue-600 text-white blue-hover"
              }`}
            >
              Prev
            </button>

            <span className="text-lg font-semibold">
              Page {currentPage} of {totalPages || 1}
            </span>

            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages || totalPages === 0}
              className={`px-4 py-2 rounded ${
                currentPage === totalPages || totalPages === 0
                  ? "bg-gray-300 cursor-not-allowed"
                  : "bg-blue-600 text-white blue-hover"
              }`}
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default MenuPage;
