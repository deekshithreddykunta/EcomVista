import React, { useEffect, useState, lazy, Suspense } from "react";
import { businessApi, getApiErrorMessage } from "./services/api";
import {
  motion,
  AnimatePresence,
} from "framer-motion";

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  BrainCircuit,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  Database,
  FileBarChart,
  Lightbulb,
  LogOut,
   LockKeyhole,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from "recharts";
const ModulePage = lazy(() => import("./ModulePages.jsx"));
import AuthScreen from "./AuthScreen.jsx";
import AcceptInvitation from "./AcceptInvitation.jsx";
import { useAuth } from "./context/useAuth.js";




const canAccessModule = (page, roles = []) => {
  const assignedRoles = Array.isArray(roles) ? roles : [];

  if (page === "Overview" || page === "My Profile") return true;
  if (assignedRoles.includes("OWNER")) return true;
  if (page === "Employee Management") return false;

  const modulePermissions = {
    "Sales": ["SALES_MANAGER", "BUSINESS_ANALYST"],
    "Products": ["INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Inventory": ["INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Profit Analysis": ["SALES_MANAGER", "BUSINESS_ANALYST"],
    "Forecasting": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Data Management": ["INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Recommendations": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Simulations": ["BUSINESS_ANALYST"],
    "Decision Tracker": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Reports": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
  };

  return (modulePermissions[page] || []).some((role) =>
    assignedRoles.includes(role)
  );
};
const navigation = [
  { label: "Overview", icon: ChartNoAxesCombined },
  { label: "Sales", icon: TrendingUp },
  { label: "Products", icon: ShoppingBag },
  { label: "Inventory", icon: Boxes },
  { label: "Profit Analysis", icon: Wallet },
  { label: "Forecasting", icon: Activity },
  { label: "Data Management", icon: Database },
  { label: "Recommendations", icon: BrainCircuit },
  { label: "Simulations", icon: Sparkles },
  { label: "Decision Tracker", icon: ClipboardList },
  { label: "Reports", icon: FileBarChart },
  { label: "Employee Management", icon: Users },
];

/* -------------------------------------------------------
   ANIMATION SETTINGS
------------------------------------------------------- */

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: "easeOut" },
  },
};

const stagger = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.09,
    },
  },
};

/* -------------------------------------------------------
   REUSABLE COMPONENTS
------------------------------------------------------- */

function Reveal({ children, delay = 0, className = "" }) {
  return (
    <motion.div
      className={className}
      variants={fadeUp}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

function AnimatedNumber({ value, prefix = "", suffix = "" }) {
  const [number, setNumber] = useState(0);

  useEffect(() => {
    let start = 0;
    const duration = 1100;
    const steps = 45;
    const increment = value / steps;

    const timer = setInterval(() => {
      start += increment;

      if (start >= value) {
        start = value;
        clearInterval(timer);
      }

      setNumber(Math.floor(start));
    }, duration / steps);

    return () => clearInterval(timer);
  }, [value]);

  return (
    <>
      {prefix}
      {number.toLocaleString("en-IN")}
      {suffix}
    </>
  );
}

function SectionHeading({ eyebrow, title, subtitle }) {
  return (
    <div>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h2 className="section-heading">{title}</h2>
      {subtitle && <p className="section-subtitle">{subtitle}</p>}
    </div>
  );
}


function MetricCard({
  icon: Icon,
  color,
  label,
  value,
  prefix = "",
  suffix = "",
  caption,
  change,
  loading = false,
}) {
  const isTextValue = typeof value === "string";

  return (
    <motion.div
      className="kpi-card"
      variants={fadeUp}
      whileHover={{ y: -5 }}
    >
      <div className="kpi-top">
        <div className={`kpi-icon ${color}`}>
          <Icon size={19} />
        </div>

        {Number.isFinite(Number(change)) &&
          change !== null &&
          change !== undefined && (
            <div className="kpi-change">
              {Number(change) >= 0
                ? <ArrowUpRight size={13} />
                : <ArrowDownRight size={13} />}
              {Math.abs(Number(change)).toFixed(1)}%
            </div>
          )}
      </div>

      <div className="kpi-label">{label}</div>

      <div className="kpi-value">
        {loading
          ? "Loading..."
          : isTextValue
            ? value
            : <AnimatedNumber
                value={Number(value) || 0}
                prefix={prefix}
                suffix={suffix}
              />}
      </div>

      <div className="kpi-caption">{caption}</div>
    </motion.div>
  );
}


/* -------------------------------------------------------
   MAIN APP
------------------------------------------------------- */

export default function App() {
  const {
    user,
    business,
    businessId,
    roles,
    loading,
    isAuthenticated,
    logout,
  } = useAuth();
  const visibleNavigation = navigation.filter((item) => canAccessModule(item.label, roles));
 const [activePage, setActivePage] = useState("Overview");
 const [showPasswordRecovery, setShowPasswordRecovery] = useState(false);
  const [dataRefreshKey, setDataRefreshKey] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [selectedInsight, setSelectedInsight] = useState(null);
  const [period, setPeriod] = useState("This year");
  const [searchTerm, setSearchTerm] = useState("");
  const displayRole = roles.includes("OWNER")

    ? "Business Owner"
    : roles.map((role) => String(role).replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase())).join(", ") || "Team Member";

  // Live Overview analytics from the authenticated business.
  const [overviewData, setOverviewData] = useState({
    loading: true,
    sales: null,
    profit: null,
    products: null,
    orders: null,
    recommendations: null,
    error: "",
  });

  useEffect(() => {
    if (!businessId) return;

    let cancelled = false;

    const today = new Date();
    const start = new Date(today);

    if (period === "This year") {
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
    } else if (period === "This month") {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
    } else {
      const daysSinceMonday = (today.getDay() + 6) % 7;
      start.setDate(today.getDate() - daysSinceMonday);
      start.setHours(0, 0, 0, 0);
    }

    const toDateString = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    const params = {
      startDate: toDateString(start),
      endDate: toDateString(today),
      groupBy: period === "This year" ? "month" : "day",
    };
Promise.allSettled([
      businessApi.salesAnalytics(businessId, params),
      businessApi.profitAnalytics(businessId, params),
      businessApi.orders(businessId),
    ]).then(([salesResult, profitResult, ordersResult]) => {
      if (cancelled) return;

      const sales =
        salesResult.status === "fulfilled"
          ? salesResult.value.data
          : null;

      const profit =
        profitResult.status === "fulfilled"
          ? profitResult.value.data
          : null;

      const orders =
        ordersResult.status === "fulfilled"
          ? ordersResult.value?.data?.orders ?? []
          : null;

      const errors = [];

      if (salesResult.status === "rejected") {
        errors.push(`Sales: ${getApiErrorMessage(salesResult.reason)}`);
      }

      if (profitResult.status === "rejected") {
        errors.push(`Profit: ${getApiErrorMessage(profitResult.reason)}`);
      }

      setOverviewData((previous) => ({
  ...previous,
  loading: false,
  sales,
  profit,
  orders,
  error: errors.join(" | "),
}));
    });

    return () => {
      cancelled = true;
    };
  }, [businessId, period, dataRefreshKey]);

  useEffect(() => {
    if (!businessId) return;

    let cancelled = false;

    const loadOverviewExtras = async () => {
      const [productsResult, recommendationsResult] = await Promise.allSettled([
        businessApi.products(businessId),
        businessApi.recommendations(businessId),
      ]);

      if (cancelled) return;

      setOverviewData((previous) => ({
        ...previous,
        products:
          productsResult.status === "fulfilled"
            ? productsResult.value?.data?.products ?? []
            : [],
        recommendations:
          recommendationsResult.status === "fulfilled"
            ? recommendationsResult.value?.data?.recommendations ?? []
            : [],
      }));
    };

    loadOverviewExtras();

    return () => {
      cancelled = true;
    };
  }, [businessId, dataRefreshKey]);
  const overviewTrend = (overviewData.sales?.salesTrend || []).map((item) => ({
    month: item.period,
    revenue: Number(item.revenue) || 0,
  }));

  const categoryRows = overviewData.sales?.categoryPerformance || [];
  const categoryRevenueTotal = categoryRows.reduce(
    (total, item) => total + (Number(item.revenue) || 0),
    0
  );

  const categoryColors = [
    "#6478F5",
    "#A78BFA",
    "#36B69A",
    "#F5A84B",
    "#E879A9",
    "#8290A8",
  ];

  const overviewSalesMix = categoryRows.map((item, index) => ({
    name: item.category || "Uncategorized",
    value: categoryRevenueTotal > 0
      ? Number(((Number(item.revenue) / categoryRevenueTotal) * 100).toFixed(1))
      : 0,
    color: categoryColors[index % categoryColors.length],
  }));


  const filteredProducts = (overviewData.products ?? []).filter((product) =>
    (product.name ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

 const selectPage = (page) => {
  if (!canAccessModule(page, roles)) return;
  setActivePage(page);
  setMobileNavOpen(false);
  setMoreOpen(false);
  setProfileOpen(false);
  setNotificationOpen(false);

  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
};

  const closePopups = () => {
    setMoreOpen(false);
    setProfileOpen(false);
    setNotificationOpen(false);
  };

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  if (window.location.pathname.replace(/\/+$/, "") === "/accept-invitation") {
    return <AcceptInvitation />;
  }

  if (loading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <h2>EcomVista</h2>
          <p>Checking your secure session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen />;
  }
if (showPasswordRecovery) {
  return (
    <AuthScreen
      recoveryOnly
      initialEmail={user?.email || ""}
      onRecoveryComplete={() => setShowPasswordRecovery(false)}
      onCancelRecovery={() => setShowPasswordRecovery(false)}
    />
  );
}
  return (
    <div className="app" onClick={closePopups}>
      {/* HEADER */}

      <header className="topbar">
        <div className="container nav-inner">
          <div className="brand">
            <div className="brand-mark">
              <ChartNoAxesCombined size={22} />
            </div>

            <div>
              <div className="brand-name">
                Ecom<span>Vista</span>
              </div>
              <div className="brand-tagline">
                See the Data. Make Smarter Decisions.
              </div>
            </div>
          </div>

          <nav className="desktop-nav">
            {visibleNavigation.slice(0, 5).map((item) => (
              <button
                key={item.label}
                className={`nav-link ${
                  activePage === item.label ? "active" : ""
                }`}
                onClick={() => selectPage(item.label)}
              >
                {item.label}
              </button>
            ))}

            <div
              className="dropdown-wrap"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                className={`nav-link ${
                  moreOpen ? "active" : ""
                }`}
                onClick={() => {
                  setMoreOpen(!moreOpen);
                  setProfileOpen(false);
                  setNotificationOpen(false);
                }}
              >
                More
              </button>

              <AnimatePresence>
                {moreOpen && (
                  <motion.div
                    className="dropdown-panel"
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  >
                    {visibleNavigation.slice(5).map((item) => {
                      const Icon = item.icon;

                      return (
                        <button
                          key={item.label}
                          className="dropdown-item"
                          onClick={() => selectPage(item.label)}
                        >
                          <Icon size={15} />
                          {item.label}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          <div className="nav-actions">
            <button
              className="icon-button"
              aria-label="Search products"
              onClick={(event) => {
                event.stopPropagation();
                scrollTo("products");
                setTimeout(() => {
                  document.getElementById("product-search")?.focus();
                }, 400);
              }}
            >
              <Search size={17} />
            </button>

            <div
              className="dropdown-wrap"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                className="icon-button"
                aria-label="Notifications"
                onClick={() => {
                  setNotificationOpen(!notificationOpen);
                  setProfileOpen(false);
                  setMoreOpen(false);
                }}
              >
                <Bell size={17} />
                <span className="notification-dot" />
              </button>

              <AnimatePresence>
                {notificationOpen && (
                  <motion.div
                    className="dropdown-panel"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                  >
                    <div className="dropdown-item">
                      <Package size={15} />
                      Review inventory levels
                    </div>
                    <div className="dropdown-item">
                      <TrendingUp size={15} />
                      Sales report is available
                    </div>
                    <div className="dropdown-item">
                      <Lightbulb size={15} />
                      New business insight
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div
              className="dropdown-wrap"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                className="profile-button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setMoreOpen(false);
                  setNotificationOpen(false);
                }}
              >
                <span className="avatar">
                  {user?.name?.trim()?.charAt(0)?.toUpperCase() || "U"}
                </span>
                <span className="profile-text">
                  <strong>{user?.name || "User"}</strong>
                  <small>{displayRole}</small>
                  {business?.name && <small>{business.name}</small>}
                </span>
                <ChevronDown size={13} />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    className="dropdown-panel"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                  >
                    <button
  className="dropdown-item"
  onClick={() => selectPage("My Profile")}
>
  <Users size={15} /> My Profile
</button>


                    <button
                      className="dropdown-item"
                      onClick={logout}
                    >
                      <LogOut size={15} /> Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              className="icon-button mobile-menu-button"
              aria-label="Toggle navigation"
              onClick={(event) => {
                event.stopPropagation();
                setMobileNavOpen(!mobileNavOpen);
              }}
            >
              {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>

        {/* MOBILE NAVIGATION */}

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              className="container mobile-nav"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              {visibleNavigation.map((item) => (
                <button
                  key={item.label}
                  className={activePage === item.label ? "active" : ""}
                  onClick={() => selectPage(item.label)}
                >
                  {item.label}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* HERO */}

      <main>
        {activePage === "Overview" ? (
          <>
        <section className="hero">
          <div className="container hero-grid">
            <motion.div
              className="hero-copy"
              initial="hidden"
              animate="visible"
              variants={stagger}
            >
              <motion.div className="hero-badge" variants={fadeUp}>
                <Sparkles size={13} />
                YOUR BUSINESS INTELLIGENCE SPACE
              </motion.div>

              <motion.h1 variants={fadeUp}>
                Turn business
                <br />
                data into <span className="gradient-text">better</span>
                <br />
                decisions.
              </motion.h1>

              <motion.p
                className="hero-description"
                variants={fadeUp}
              >
                One clear view of your business. Understand sales,
                discover product trends, monitor inventory and make
                smarter decisions with explainable insights.
              </motion.p>

              <motion.div className="hero-actions" variants={fadeUp}>
                <button
                  className="primary-button"
                  onClick={() => scrollTo("analytics")}
                >
                  Explore Dashboard <ArrowRight size={15} />
                </button>

                <button
                  className="secondary-button"
                  onClick={() => scrollTo("intelligence")}
                >
                  View Insights <Lightbulb size={15} />
                </button>
              </motion.div>
            </motion.div>

            <motion.div
              className="hero-visual"
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
            >
              <div className="visual-glow" />
              <div className="visual-ring" />

              <motion.div
                className="visual-card"
                animate={{ y: [0, -8, 0] }}
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                <div className="visual-card-top">
                  <div className="visual-card-title">
                    Business Performance
                  </div>

                  <div className="live-label">
                    <span className="live-dot" />
                    OVERVIEW
                  </div>
                </div>

                <div className="visual-revenue">{new Intl.NumberFormat("en-IN", { style: "currency", currency: business?.currency || "INR", notation: "compact", maximumFractionDigits: 1 }).format(Number(overviewData.sales?.summary?.totalRevenue) || 0)}</div>

                <div className="visual-growth">
                  {overviewData.sales?.summary?.revenueGrowth != null
                    ? `${Number(overviewData.sales.summary.revenueGrowth).toFixed(1)}% compared with previous period`
                    : overviewData.loading ? "Loading business performance..." : "Growth data unavailable"}
                </div>

                <div className="visual-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={overviewTrend}>
                      <defs>
                        <linearGradient
                          id="heroGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#6478F5"
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="100%"
                            stopColor="#6478F5"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>

                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#6478F5"
                        strokeWidth={3}
                        fill="url(#heroGradient)"
                        isAnimationActive
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </motion.div>

              <div className="floating-note one">
                <div className="floating-icon">
                  <TrendingUp size={16} />
                </div>
                <div>
                  <strong>Sales insights</strong>
                  <small>Understand performance</small>
                </div>
              </div>

              <div className="floating-note two">
                <div className="floating-icon">
                  <BrainCircuit size={16} />
                </div>
                <div>
                  <strong>Smart decisions</strong>
                  <small>Evidence-based suggestions</small>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* KPI SECTION */}

        <section className="section" id="analytics">
          <div className="container">
            <div className="section-top">
              <SectionHeading
                eyebrow="BUSINESS SNAPSHOT"
                title="Your business at a glance"
                subtitle="A quick overview of important business performance indicators."
              />

              <select
                className="period-select"
                value={period}
                onChange={(event) => {
                  setOverviewData((previous) => ({
                    ...previous,
                    loading: true,
                    error: "",
                  }));
                  setPeriod(event.target.value);
                }}
              >
                <option>This year</option>
                <option>This month</option>
                <option>This week</option>
              </select>
              {overviewData.error && (
                <p className="panel-subtitle" role="status">
                  {overviewData.error}
                </p>
              )}
            </div>

            <motion.div
              className="kpi-grid"
              variants={stagger}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
            >
              <MetricCard
                icon={Wallet}
                color="blue"
                label="Total Revenue"
                value={Number(overviewData.sales?.summary?.totalRevenue) || 0}
                prefix={business?.currency === "INR" ? "\u20B9" : `${business?.currency || "INR"} `}
                caption="Actual sales revenue"
                change={overviewData.sales?.summary?.revenueGrowth}
                loading={overviewData.loading}
              />

              <MetricCard
                icon={ShoppingBag}
                color="violet"
                label="Total Orders"
                value={Number(overviewData.sales?.summary?.totalOrders) || 0}
                caption="Orders in selected period"
                change={overviewData.sales?.summary?.orderGrowth}
                loading={overviewData.loading}
              />


<MetricCard
  icon={TrendingUp}
  color="green"
  label="Estimated Gross Profit"
  value={
    (() => {
      if (
        !Array.isArray(overviewData.orders) ||
        !Array.isArray(overviewData.products) ||
        !overviewData.sales?.summary
      ) {
        return "Unavailable";
      }

      const today = new Date();
      const end = new Date(today);
      end.setHours(23, 59, 59, 999);

      const start = new Date(today);

      if (period === "This year") {
        start.setMonth(0, 1);
        start.setHours(0, 0, 0, 0);
      } else if (period === "This month") {
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
      } else {
        const daysSinceMonday = (today.getDay() + 6) % 7;
        start.setDate(today.getDate() - daysSinceMonday);
        start.setHours(0, 0, 0, 0);
      }

      const productCosts = new Map(
        overviewData.products.map((product) => [
          product.id,
          product.costPrice == null ? null : Number(product.costPrice),
        ])
      );

      const relevantOrders = overviewData.orders.filter((order) => {
        const orderDate = new Date(order.orderDate);

        return (
          !["CANCELLED", "RETURNED"].includes(order.status) &&
          orderDate >= start &&
          orderDate <= end
        );
      });

      const hasMissingCosts = relevantOrders.some(
        (order) =>
          !Array.isArray(order.items) ||
          order.items.some(
            (item) => !Number.isFinite(productCosts.get(item.productId))
          )
      );

      if (hasMissingCosts) return "Cost data unavailable";

      const estimatedCost = relevantOrders.reduce(
        (total, order) =>
          total +
          order.items.reduce(
            (orderTotal, item) =>
              orderTotal +
              productCosts.get(item.productId) * Number(item.quantity || 0),
            0
          ),
        0
      );

      const revenue = Number(overviewData.sales.summary.totalRevenue);

      if (!Number.isFinite(revenue)) return "Unavailable";

      return revenue - estimatedCost;
    })()
  }
  prefix={
    business?.currency === "INR"
      ? "\u20B9"
      : `${business?.currency || "INR"} `
  }
  caption="Estimated using current product costs; historical costs are unverified"
  loading={
    overviewData.loading ||
    overviewData.orders === null ||
    overviewData.products === null
  }
/>

              <MetricCard
                icon={Activity}
                color="orange"
                label="Average Order Value"
                value={Number(overviewData.sales?.summary?.averageOrderValue) || 0}
                prefix={business?.currency === "INR" ? "\u20B9" : `${business?.currency || "INR"} `}
                caption="Average revenue per order"
                loading={overviewData.loading}
              />

            </motion.div>
          </div>
        </section>

        {/* CHARTS */}

        <section className="section">
          <div className="container">
            <div className="section-top">
              <SectionHeading
                eyebrow="PERFORMANCE ANALYTICS"
                title="Understand your numbers"
                subtitle="Explore revenue trends and the contribution of different product categories."
              />
            </div>

            <div className="dashboard-grid">
              <Reveal>
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">Revenue trajectory</h3>
                      <p className="panel-subtitle">
                        Revenue trend based on your business data
                      </p>
                    </div>

                    <span className="eyebrow">LIVE DATA</span>
                  </div>

                  <div className="chart-container">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={overviewTrend}
                        margin={{
                          top: 8,
                          right: 8,
                          left: -15,
                          bottom: 0,
                        }}
                      >
                        <defs>
                          <linearGradient
                            id="revenueGradient"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#6478F5"
                              stopOpacity={0.22}
                            />
                            <stop
                              offset="100%"
                              stopColor="#6478F5"
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>

                        <CartesianGrid
                          stroke="#eef0f7"
                          strokeDasharray="4 5"
                          vertical={false}
                        />

                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{
                            fill: "#9298ad",
                            fontSize: 10,
                          }}
                        />

                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{
                            fill: "#9298ad",
                            fontSize: 10,
                          }}
                          tickFormatter={(value) =>
                            `â‚¹${value / 1000}k`
                          }
                        />

                        <Tooltip
                          contentStyle={{
                            border: "1px solid #e8eaf3",
                            borderRadius: 12,
                            fontSize: 11,
                          }}
                          formatter={(value) =>
                            `â‚¹${Number(value).toLocaleString("en-IN")}`
                          }
                        />

                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#6478F5"
                          strokeWidth={3}
                          fill="url(#revenueGradient)"
                          name="Revenue"
                          activeDot={{ r: 5 }}
                          isAnimationActive
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="chart-legend">
                    <div className="legend-item">
                      <span
                        className="legend-dot"
                        style={{ background: "#6478F5" }}
                      />
                      Revenue
                    </div>
                  </div>
                </div>
              </Reveal>

              <Reveal delay={0.1}>
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">Sales mix</h3>
                      <p className="panel-subtitle">
                        Contribution by product category
                      </p>
                    </div>
                  </div>

                  <div style={{ height: 180 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={overviewSalesMix}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={76}
                          paddingAngle={5}
                          stroke="none"
                          isAnimationActive
                        >
                          {overviewSalesMix.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={entry.color}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          formatter={(value) => `${value}%`}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="sales-mix">
                    {overviewSalesMix.map((channel) => (
                      <div className="mix-item" key={channel.name}>
                        <div className="mix-info">
                          <span>{channel.name}</span>
                          <strong>{channel.value}%</strong>
                        </div>

                        <div className="progress-track">
                          <motion.div
                            className="progress-fill"
                            style={{
                              width: `${channel.value}%`,
                              background: channel.color,
                            }}
                            initial={{ width: 0 }}
                            whileInView={{
                              width: `${channel.value}%`,
                            }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.9 }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mix-summary">
                    <strong>Category performance</strong>
                    <p>
                      Compare category revenue, costs and profit
                      margins to identify which product categories
                      performs best.
                    </p>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* PRODUCTS */}

        <section className="section" id="products">
          <div className="container">
            <div className="section-top">
              <SectionHeading
                eyebrow="PRODUCT PERFORMANCE"
                title="Products driving your sales"
                subtitle="Review the products contributing to your business performance."
              />

              <div className="product-toolbar">
                <div className="search-box">
                  <Search size={15} />

                  <input
                    id="product-search"
                    type="text"
                    placeholder="Search products..."
                    value={searchTerm}
                    onChange={(event) =>
                      setSearchTerm(event.target.value)
                    }
                  />
                </div>
              </div>
            </div>

            <Reveal>
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Top performing products</h3>
                    <p className="panel-subtitle">
                      Live inventory and product pricing
                    </p>
                  </div>
                </div>

                <div className="product-list">
                  {filteredProducts.length > 0 ? (
                    filteredProducts.map((product, index) => (
                      <motion.div
                        className="product-row"
                        key={product.name}
                        initial={{ opacity: 0, x: -15 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: index * 0.08 }}
                      >
                        <div className="product-avatar">
                          <Package size={18} />
                        </div>

                        <div>
                          <div className="product-name">
                            {product.name}
                          </div>
                          <div className="product-category">
                            {product.category}
                          </div>
                        </div>

                        <div className="product-bar">
                          <motion.div
                            className="product-bar-fill"
                            initial={{ width: 0 }}
                            whileInView={{
                              width: `${Math.min(100, (Number(product.stockQuantity ?? 0) / Math.max(...(overviewData.products ?? []).map((item) => Number(item.stockQuantity ?? 0)), 1)) * 100)}%`,
                            }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.9 }}
                          />
                        </div>

                        <div className="product-sales">
                          Stock: {Number(product.stockQuantity ?? 0).toLocaleString("en-IN")} Â· â‚¹{Number(product.sellingPrice ?? 0).toLocaleString("en-IN")}
                        </div>
                      </motion.div>
                    ))
                  ) : (
                    <p className="muted">
                      No matching products found.
                    </p>
                  )}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* BUSINESS INTELLIGENCE */}

        <section className="intelligence-section" id="intelligence">
          <div className="container">
            <Reveal>
              <div className="intelligence-panel">
                <div className="intelligence-header">
                  <div>
                    <div className="eyebrow" style={{ color: "#b9c3ff" }}>
                      ECOMVISTA INTELLIGENCE
                    </div>

                    <h2 className="section-heading">
                      Insights that explain the why.
                    </h2>

                    <p className="section-subtitle">
                      Understand the evidence behind a business
                      recommendation, not just the recommendation itself.
                    </p>
                  </div>

                  <BrainCircuit size={35} color="#c5caff" />
                </div>

                <div className="intelligence-cards">
                  {(overviewData.recommendations ?? []).map((insight, index) => {
                    const Icon = Lightbulb;
                    const insightTitle =
                      insight.title || insight.action || insight.recommendation || "Business recommendation";
                    const insightType =
                      insight.priority || insight.type || insight.category || "Recommendation";
                    const insightDescription =
                      insight.description || insight.reason || insight.explanation || insight.action || "Review the recommendation details for supporting evidence.";

                    return (
                      <motion.div
                        key={insight.id}
                        className="insight-card"
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: index * 0.12 }}
                        onClick={() => setSelectedInsight(insight)}
                        whileHover={{ y: -5 }}
                      >
                        <div className="insight-type">
                          <Icon size={12} />
                          {insightType}
                        </div>

                        <h3>{insightTitle}</h3>
                        <p>{insightDescription}</p>

                        <div className="insight-action">
                          Explore reasoning <ArrowRight size={13} />
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* DECISION TOOLS */}

        <section className="section">
          <div className="container">
            <div className="section-top">
              <SectionHeading
                eyebrow="DECISION SUPPORT"
                title="Move from analysis to action"
                subtitle="Tools to evaluate business changes and track their outcomes."
              />
            </div>

            <div className="action-grid">
              <Reveal>
                <div
                  className="action-card"
                  onClick={() => selectPage("Forecasting")}
                  role="button"
                  tabIndex={0}
                >
                  <div className="action-icon">
                    <Activity size={20} />
                  </div>

                  <div>
                    <h3>Predict</h3>
                    <p>
                      Explore demand, sales and inventory forecasts
                      using historical business data.
                    </p>
                  </div>

                  <ArrowRight className="action-arrow" size={16} />
                </div>
              </Reveal>

              <Reveal delay={0.08}>
                <div
                  className="action-card"
                  onClick={() => selectPage("Simulations")}
                  role="button"
                  tabIndex={0}
                >
                  <div className="action-icon">
                    <Sparkles size={20} />
                  </div>

                  <div>
                    <h3>Simulate</h3>
                    <p>
                      Test pricing, discount and inventory changes
                      before applying them.
                    </p>
                  </div>

                  <ArrowRight className="action-arrow" size={16} />
                </div>
              </Reveal>

              <Reveal delay={0.16}>
                <div
                  className="action-card"
                  onClick={() => selectPage("Decision Tracker")}
                  role="button"
                  tabIndex={0}
                >
                  <div className="action-icon">
                    <ClipboardList size={20} />
                  </div>

                  <div>
                    <h3>Track decisions</h3>
                    <p>
                      Compare expected and actual outcomes of
                      business decisions.
                    </p>
                  </div>

                  <ArrowRight className="action-arrow" size={16} />
                </div>
              </Reveal>
            </div>
          </div>
        </section>

          </>
               ) : activePage === "My Profile" ? (
          <main className="module-page">
            <div className="container">
              <motion.div
                className="module-hero"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div>
                  <div className="eyebrow">ACCOUNT</div>
                  <h1>My Profile</h1>
                  <p>View your account and business information.</p>
                </div>
              </motion.div>

              <section className="module-panel">
                <div className="module-panel-heading">
                  <div>
                    <h2>Account Information</h2>
                    <p>Your authenticated EcomVista account details.</p>
                  </div>
                </div>

                <div className="profile-details">
                  <div>
                    <span>Full Name</span>
                    <strong>{user?.name || "Not available"}</strong>
                  </div>

                  <div>
                    <span>Email Address</span>
                    <strong>{user?.email || "Not available"}</strong>
                  </div>

                  <div>
                    <span>Role</span>
                    <strong>{displayRole || "Team Member"}</strong>
                  </div>

                  <div>
                    <span>Business</span>
                    <strong>{business?.name || "Not available"}</strong>
                  </div>
                                  <div className="profile-security-action">
                  <div>
                    <strong>Password & Security</strong>
                    <p>Change your account password using secure email verification.</p>
                  </div>

                  <button
                    type="button"
                    className="password-recovery-button"
                    onClick={() => setShowPasswordRecovery(true)}
                  >
                    <LockKeyhole size={16} />
                    Reset Password
                  </button>
                </div>
                </div>

              </section>
            </div>
          </main>

        ) : (
          <Suspense
            fallback={
              <div className="module-page">
                <div className="container">Loading module...</div>
              </div>
            }
          >
           <ModulePage
  key={activePage}
  page={activePage}
  businessId={businessId}
  roles={roles}
  onDataImported={() => {
                setOverviewData((previous) => ({
                  ...previous,
                  loading: true,
                  error: "",
                }));
                setDataRefreshKey((current) => current + 1);
                setActivePage("Overview");
              }}
            />
          </Suspense>
        )}
      </main>

      {/* FOOTER */}

      <footer className="footer">
        <div className="container footer-inner">
          <div>
         <strong>EcomVista</strong> Â· See the Data. Make Smarter Decisions.
          </div>

          <div>
            Â© 2026 EcomVista. Business intelligence dashboard.
          </div>
        </div>
      </footer>

      {/* INSIGHT MODAL */}

      <AnimatePresence>
        {selectedInsight && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedInsight(null)}
          >
            <motion.div
              className="modal"
              initial={{ opacity: 0, y: 25, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 25, scale: 0.96 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <div className="eyebrow">
                    EXPLAINABLE BUSINESS INSIGHT
                  </div>
                  <h2>{selectedInsight.title}</h2>
                </div>

                <button
                  className="modal-close"
                  onClick={() => setSelectedInsight(null)}
                  aria-label="Close insight"
                >
                  <X size={17} />
                </button>
              </div>

              <p>{selectedInsight.description || selectedInsight.reason || selectedInsight.explanation || selectedInsight.action || "Review this recommendation and its supporting business data."}</p>

              <div className="modal-recommendation">
                <strong>Why this insight?</strong>
                <p>{selectedInsight.reason || selectedInsight.explanation || selectedInsight.evidence || "The backend has not provided additional reasoning for this recommendation."}</p>
              </div>

              <div className="modal-recommendation">
                <strong>Suggested action</strong>
                <p>{selectedInsight.action || selectedInsight.recommendation || selectedInsight.suggestedAction || "Review the recommended action in the Recommendations module."}</p>
              </div>

              <div className="modal-recommendation">
                <strong>Potential business impact</strong>
                <p>{selectedInsight.expectedImpact || selectedInsight.impact || selectedInsight.estimatedImpact || "No quantified impact has been provided."}</p>
              </div>


              <button
                className="primary-button"
                onClick={() => setSelectedInsight(null)}
              >
                Close insight
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

