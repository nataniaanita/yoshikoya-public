import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { useEffect } from "react";
import "./styles/globalEffect.css";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import RegisterPage from "./pages/RegisterPage";
import ProfilePage from "./pages/ProfilePage";
import MenuPage from "./pages/MenuPage";
import MainLayout from "./layouts/MainLayout";
import CartPage from "./pages/CartPage";
import CreateMenuPage from "./pages/admin/CreateMenuPage";
import VoucherPage from "./pages/admin/VoucherPage";
import EditMenuPage from "./pages/admin/EditMenuPage";
import IngredientSupplyPage from "./pages/admin/IngredientSupplyPage";
import NotificationPage from "./pages/NotificationPage";
import BranchPage from "./pages/admin/BranchPage";
import TransactionPage from "./pages/TransactionPage";
import JobManagementPage from "./pages/admin/JobManagementPage";
import JobListPage from "./pages/JobListPage";
import MyApplicationPage from "./pages/MyApplicationPage";
import TransactionDetailView from "./pages/TransactionDetailView";
import TransactionListPage from "./pages/TransactionListPage";
import EmployeeListPage from "./pages/admin/EmployeeListPage";

function App() {
  useEffect(() => {
    const spotlight = document.createElement("div");
    spotlight.id = "spotlight";
    document.body.appendChild(spotlight);

    const moveCursor = (e: MouseEvent) => {
      spotlight.style.left = `${e.clientX}px`;
      spotlight.style.top = `${e.clientY}px`;
    };

    document.addEventListener("mousemove", moveCursor);

    return () => {
      document.removeEventListener("mousemove", moveCursor);
      spotlight.remove();
    };
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const ripple = document.createElement("span");
      ripple.className = "click-ripple";

      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      ripple.style.width = ripple.style.height = "20px";
      ripple.style.marginLeft = "-15px";
      ripple.style.marginTop = "-15px";

      document.body.appendChild(ripple);

      setTimeout(() => {
        ripple.remove();
      }, 600);
    };

    document.addEventListener("click", handleClick);

    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, []);

  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={
            <MainLayout>
              <HomePage />
            </MainLayout>
          }
        />
        <Route
          path="/login"
          element={
            <MainLayout>
              <LoginPage />
            </MainLayout>
          }
        />
        <Route
          path="/register"
          element={
            <MainLayout>
              <RegisterPage />
            </MainLayout>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
        <Route
          path="/menu"
          element={
            <MainLayout>
              <MenuPage />
            </MainLayout>
          }
        />
        <Route
          path="/cart"
          element={
            <MainLayout>
              <CartPage />
            </MainLayout>
          }
        />
        <Route
          path="/create-menu"
          element={
            <MainLayout>
              <CreateMenuPage />
            </MainLayout>
          }
        />
        <Route
          path="/voucher"
          element={
            <MainLayout>
              <VoucherPage />
            </MainLayout>
          }
        />
        <Route
          path="/edit-menu/:id"
          element={
            <MainLayout>
              <EditMenuPage />
            </MainLayout>
          }
        />
        <Route
          path="/ingredient-supply"
          element={
            <MainLayout>
              <IngredientSupplyPage />
            </MainLayout>
          }
        />
        <Route
          path="/notifications"
          element={
            <MainLayout>
              <NotificationPage />
            </MainLayout>
          }
        />
        <Route
          path="/branches"
          element={
            <MainLayout>
              <BranchPage />
            </MainLayout>
          }
        />
        <Route
          path="/transaction"
          element={
            <MainLayout>
              <TransactionPage />
            </MainLayout>
          }
        />
        <Route
          path="/job-manage"
          element={
            <MainLayout>
              <JobManagementPage />
            </MainLayout>
          }
        />
        <Route
          path="/job-list"
          element={
            <MainLayout>
              <JobListPage />
            </MainLayout>
          }
        />
        <Route
          path="/my-application"
          element={
            <MainLayout>
              <MyApplicationPage />
            </MainLayout>
          }
        />
        <Route
          path="/transaction-detail/:id"
          element={
            <MainLayout>
              <TransactionDetailView />
            </MainLayout>
          }
        />
        <Route
          path="/transaction-list"
          element={
            <MainLayout>
              <TransactionListPage />
            </MainLayout>
          }
        />
        <Route
          path="/employee-list"
          element={
            <MainLayout>
              <EmployeeListPage />
            </MainLayout>
          }
        />
      </Routes>
    </Router>
  );
}

export default App;
