import { Routes, Route } from "react-router-dom";
import { lazy, Suspense, memo } from "react";

import Layout from "./components/Layout";
import InstallBanner from "./components/InstallBanner";
import IosInstallCTA from "./components/IosInstallCTA";

// Eager pages
import Home from "./pages/Home";
import Shop from "./pages/Shop";

// User pages
const ProductPage = lazy(() => import("./pages/ProductPage"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Profile = lazy(() => import("./pages/Profile"));
const Login = lazy(() => import("./pages/Login"));
const Orders = lazy(() => import("./pages/Orders"));
const InstallPage = lazy(() => import("./pages/InstallPage"));
const InstallAndroid = lazy(() => import("./pages/InstallAndroid"));
const InstallIphone = lazy(() => import("./pages/InstallIphone"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Admin
const Admin = lazy(() => import("./pages/admin/Admin"));
const AdminProducts = lazy(() => import("./pages/admin/AdminProducts"));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders"));
const AdminCustomers = lazy(() => import("./pages/admin/AdminCustomers"));
const AdminCategories = lazy(() => import("./pages/admin/AdminCategories"));
const AdminPromos = lazy(() => import("./pages/admin/AdminPromos"));
const AdminBanners = lazy(() => import("./pages/admin/AdminBanners"));
const AdminReviews = lazy(() => import("./pages/admin/AdminReviews"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));

const LoadingFallback = memo(() => (
  <div className="min-h-screen flex items-center justify-center bg-white">
    <div className="flex flex-col items-center gap-4">
      <div className="w-10 h-10 border-4 border-pink-500 border-t-transparent rounded-full animate-spin"></div>
      <p className="text-xs uppercase tracking-[0.35em] text-neutral-500">Loading...</p>
    </div>
  </div>
));

export default function App() {
  return (
    <>
      <InstallBanner />
      <IosInstallCTA />

      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route element={<Layout />}>
            {/* Public */}
            <Route index element={<Home />} />
            <Route path="/" element={<Home />} />

            <Route path="/shop" element={<Shop />} />
            <Route path="/shop/:category" element={<Shop />} />

            <Route path="/product/:id" element={<ProductPage />} />

            <Route path="/cart" element={<Cart />} />

            <Route path="/checkout" element={<Checkout />} />

            <Route path="/login" element={<Login />} />

            <Route path="/orders" element={<Orders />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/account" element={<Profile />} />

            <Route path="/install" element={<InstallPage />} />
            <Route path="/android" element={<InstallAndroid />} />
            <Route path="/iphone" element={<InstallIphone />} />
            <Route path="/ios" element={<InstallIphone />} />

            {/* Admin */}

            <Route path="/admin" element={<Admin />}>
              <Route index element={<AdminProducts />} />

              <Route path="products" element={<AdminProducts />} />

              <Route path="orders" element={<AdminOrders />} />

              <Route path="customers" element={<AdminCustomers />} />

              <Route path="categories" element={<AdminCategories />} />

              <Route path="promos" element={<AdminPromos />} />

              <Route path="banners" element={<AdminBanners />} />

              <Route path="reviews" element={<AdminReviews />} />

              <Route path="settings" element={<AdminSettings />} />
            </Route>

            {/* 404 */}

            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
